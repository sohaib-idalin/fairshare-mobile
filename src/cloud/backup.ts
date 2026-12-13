import { Directory, File, Paths } from 'expo-file-system';
import { db } from '@/data/db';
import { exportAll, importBundle, parseBundle, previewImport, type ImportPreview } from '@/data/dataio';
import { logActivity } from '@/data/activity';
import { uuidv7 } from '@/domain/ids';
import type { Attachment } from '@/domain/types';
import { useSettings } from '@/features/settings/store';
import { takeSafetyExport } from '@/sync/tiers';
import { useSync } from '@/sync/status';
import { cursorKey } from '@/sync/engine';
import { useAuth } from './auth';
import { CloudError, getSupabase, isNetworkError } from './client';
import { deviceName } from './device';
import { byteaHex, decodeBackup, encodeBackup, fromByteaHex, toChunks, type BackupAttachment, type BackupFile } from './backupFile';
import { backupsToPrune, fingerprint, isBackupDue } from './backupPolicy';

/**
 * Backups to the person's own account, the same as the web app's: point-in-time
 * copies, apart from live sync, for a lost phone or a bad import. A backup made
 * here can be restored on the web and the other way round.
 */
export interface BackupInfo {
  id: string;
  createdAt: string;
  sizeBytes: number;
  deviceName: string;
  pinned: boolean;
  kind: 'manual' | 'auto';
  counts: Record<string, number>;
}

const LAST_KEY = 'backup.lastAt';
const PRINT_KEY = 'backup.fingerprint';

function requireUser() {
  const u = useAuth.getState().user;
  if (!u) throw new CloudError('Sign in with Google first.', 'FS_AUTH');
  return u;
}

function cloudError(error: { message: string; code?: string }): CloudError {
  if (isNetworkError(error)) return new CloudError('Connect to the internet to use backups.', 'NETWORK');
  return new CloudError(error.message, error.code ?? 'UNKNOWN');
}

async function dataFingerprint(): Promise<string> {
  const tables = { friends: db.friends, friendTransactions: db.friendTransactions, groups: db.groups, groupMembers: db.groupMembers, expenses: db.expenses, comments: db.comments } as const;
  const parts: Record<string, { count: number; newest: number }> = {};
  for (const [name, t] of Object.entries(tables)) {
    const rows = (await t.toArray()) as { updatedAt: number }[];
    parts[name] = { count: rows.length, newest: rows.reduce((m, r) => Math.max(m, r.updatedAt), 0) };
  }
  return fingerprint(parts);
}

type Row = { id: string; created_at: string; size_bytes: number; device_name: string; pinned: boolean; kind: 'manual' | 'auto'; counts: Record<string, number> | null };
const COLUMNS = 'id, created_at, size_bytes, device_name, pinned, kind, counts';
const toInfo = (r: Row): BackupInfo => ({ id: r.id, createdAt: r.created_at, sizeBytes: r.size_bytes, deviceName: r.device_name, pinned: r.pinned, kind: r.kind, counts: r.counts ?? {} });

export async function listBackups(): Promise<BackupInfo[]> {
  requireUser();
  const sb = await getSupabase();
  const { data, error } = await sb.from('backups').select(COLUMNS).order('created_at', { ascending: false });
  if (error) throw cloudError(error);
  return (data as Row[]).map(toInfo);
}

/** Receipts as base64, read from this phone's files; any file that is gone is left out. */
async function attachmentsOut(list: Attachment[]): Promise<BackupAttachment[]> {
  const out: BackupAttachment[] = [];
  for (const { uri, ...meta } of list) {
    try {
      const f = new File(uri);
      if (f.exists) out.push({ ...meta, data: await f.base64() });
    } catch {
      /* a receipt that can't be read is skipped, not the whole backup */
    }
  }
  return out;
}

/** Writes restored receipts into the app's receipts folder and returns their rows. */
function attachmentsIn(list: BackupAttachment[]): Attachment[] {
  const folder = new Directory(Paths.document, 'attachments');
  if (!folder.exists) folder.create({ intermediates: true });
  const out: Attachment[] = [];
  for (const { data, ...meta } of list) {
    try {
      const target = new File(folder, meta.id);
      target.create({ overwrite: true });
      target.write(data, { encoding: 'base64' });
      out.push({ ...(meta as Omit<Attachment, 'uri'>), uri: target.uri });
    } catch {
      /* skip a receipt that can't be written */
    }
  }
  return out;
}

export async function createBackup(kind: 'manual' | 'auto' = 'manual'): Promise<BackupInfo> {
  const user = requireUser();
  const bundle = await exportAll();
  const file: BackupFile = { kind: 'fairshare-backup', v: 1, createdAt: new Date().toISOString(), deviceName: deviceName(), bundle };
  if (useSettings.getState().backupIncludeAttachments) file.attachments = await attachmentsOut(await db.attachments.toArray());
  const gz = encodeBackup(file);
  const counts = {
    friends: bundle.friends.filter((f) => !f.deletedAt).length,
    transactions: bundle.friendTransactions.filter((t) => !t.deletedAt).length,
    groups: bundle.groups.filter((g) => !g.deletedAt).length,
    expenses: bundle.expenses.filter((e) => !e.deletedAt).length,
    attachments: file.attachments?.length ?? 0,
  };

  const sb = await getSupabase();
  const id = uuidv7();
  const { data, error } = await sb
    .from('backups')
    .insert({ id, size_bytes: gz.byteLength, schema_version: bundle.schemaVersion, device_name: file.deviceName, kind, counts })
    .select(COLUMNS)
    .single();
  if (error) throw cloudError(error);

  const path = `${user.id}/${id}.json.gz`;
  const up = await sb.storage.from('backups').upload(path, gz, { contentType: 'application/gzip', upsert: false });
  if (!up.error) {
    await sb.from('backups').update({ storage_path: path }).eq('id', id);
  } else {
    // Storage unavailable: keep the backup in the database instead, like the web app.
    const chunks = toChunks(gz);
    const ins = await sb.from('backup_chunks').insert(chunks.map((c, idx) => ({ backup_id: id, idx, data: byteaHex(c) })));
    if (ins.error) {
      await sb.from('backups').delete().eq('id', id);
      throw new CloudError('The backup couldn’t be saved. Try again.', ins.error.code ?? 'UNKNOWN');
    }
    await sb.from('backups').update({ chunk_count: chunks.length }).eq('id', id);
  }

  await db.meta.put({ key: LAST_KEY, value: Date.now() });
  await db.meta.put({ key: PRINT_KEY, value: await dataFingerprint() });
  void pruneBackups().catch(() => undefined);
  return toInfo(data as Row);
}

/** Keeps the newest 10, one a day for the last 7 days, and every pinned backup. */
export async function pruneBackups(): Promise<number> {
  const list = await listBackups();
  const doomed = backupsToPrune(list.map((b) => ({ id: b.id, createdAt: Date.parse(b.createdAt), pinned: b.pinned })), Date.now());
  for (const id of doomed) await deleteBackup(id);
  return doomed.length;
}

export async function deleteBackup(id: string): Promise<void> {
  const user = requireUser();
  const sb = await getSupabase();
  await sb.storage.from('backups').remove([`${user.id}/${id}.json.gz`]);
  const { error } = await sb.from('backups').delete().eq('id', id);
  if (error) throw cloudError(error);
}

export async function setBackupPinned(id: string, pinned: boolean): Promise<void> {
  requireUser();
  const sb = await getSupabase();
  const { error } = await sb.from('backups').update({ pinned }).eq('id', id);
  if (error) throw cloudError(error);
}

export async function downloadBackup(id: string): Promise<BackupFile> {
  requireUser();
  const sb = await getSupabase();
  const { data: row, error } = await sb.from('backups').select('storage_path, chunk_count').eq('id', id).single();
  if (error) throw cloudError(error);
  const meta = row as { storage_path: string | null; chunk_count: number };
  let gz: Uint8Array;
  if (meta.storage_path) {
    const dl = await sb.storage.from('backups').download(meta.storage_path);
    if (dl.error) throw new CloudError('The backup file couldn’t be downloaded.', 'STORAGE');
    gz = new Uint8Array(await dl.data.arrayBuffer());
  } else {
    const { data, error: e2 } = await sb.from('backup_chunks').select('idx, data').eq('backup_id', id).order('idx');
    if (e2) throw cloudError(e2);
    const parts = (data as { data: string }[]).map((c) => fromByteaHex(c.data));
    gz = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      gz.set(p, at);
      at += p.length;
    }
  }
  const file = decodeBackup(gz);
  // The file is checked the same way as an imported one before anything touches the database.
  return { ...file, bundle: parseBundle(JSON.stringify(file.bundle)) };
}

export interface RestorePlan {
  file: BackupFile;
  preview: ImportPreview;
  /** What this phone holds now, for the "on this phone now" line. */
  current: { friends: number; transactions: number; groups: number; expenses: number };
}

export async function planRestore(id: string): Promise<RestorePlan> {
  const file = await downloadBackup(id);
  const preview = await previewImport(file.bundle);
  const live = <T extends { deletedAt: string | null }>(rows: T[]) => rows.filter((r) => !r.deletedAt).length;
  return {
    file,
    preview,
    current: {
      friends: live(await db.friends.toArray()),
      transactions: live(await db.friendTransactions.toArray()),
      groups: live(await db.groups.toArray()),
      expenses: live(await db.expenses.toArray()),
    },
  };
}

/**
 * Applies a backup. A safety copy of what is here now is kept on the phone
 * first (the last five are kept), so a wrong restore can be undone.
 */
export async function applyRestore(plan: RestorePlan, mode: 'merge' | 'replace'): Promise<void> {
  await takeSafetyExport('Before restoring a backup');
  // Replace without receipts in the backup keeps this phone's receipts files.
  const kept = mode === 'replace' && !plan.file.attachments ? await db.attachments.toArray() : [];
  await importBundle(plan.file.bundle, mode);
  const atts = plan.file.attachments ? attachmentsIn(plan.file.attachments) : kept;
  if (atts.length) {
    const owners = new Set([...(await db.friendTransactions.toCollection().primaryKeys()), ...(await db.expenses.toCollection().primaryKeys())]);
    await db.attachments.bulkPut(atts.filter((a) => owners.has(a.ownerId)));
  }
  // Rows synced since the backup was made must come back: pull everything again.
  const user = useAuth.getState().user;
  if (user) await db.meta.delete(cursorKey(user.id));
  void import('@/sync/controller').then((m) => m.requestSync('full', 0)).catch(() => undefined);
  void logActivity({ kind: 'backup.restore', title: mode === 'replace' ? 'Replaced data with a backup' : 'Merged a backup', subtitle: `From ${plan.file.deviceName}` });
}

let autoRunning = false;
/** Runs after a sync when the schedule says a backup is due and data changed. */
export async function maybeAutoBackup(): Promise<void> {
  const { backupSchedule } = useSettings.getState();
  if (autoRunning || backupSchedule === 'manual' || !useAuth.getState().user || useSync.getState().otherAccount) return;
  autoRunning = true;
  try {
    const last = ((await db.meta.get(LAST_KEY))?.value as number | undefined) ?? null;
    const changed = ((await db.meta.get(PRINT_KEY))?.value as string | undefined) !== (await dataFingerprint());
    if (isBackupDue(backupSchedule, last, Date.now(), changed)) await createBackup('auto');
  } finally {
    autoRunning = false;
  }
}

export async function lastBackupAt(): Promise<number | null> {
  return ((await db.meta.get(LAST_KEY))?.value as number | undefined) ?? null;
}
