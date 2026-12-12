import { db } from '@/data/db';
import { downloadExport, exportAll, importBundle, previewImport, type ImportPreview } from '@/data/dataio';
import { useSettings } from '@/state/settings';
import { uuidv7 } from '@/domain/ids';
import { attachmentData, attachmentFromBackup } from '@/platform/dataFiles';
import { deviceName } from './device';
import { logActivity } from '@/data/activity';
import { takeSafetyExport } from '@/sync/tiers';
import { getSupabase, CloudError } from './client';
import { useAuth } from './auth';
import { byteaHex, decodeBackup, encodeBackup, fromBase64, fromByteaHex, toChunks, type BackupAttachment, type BackupFile } from './backupFile';
import { backupsToPrune, fingerprint, isBackupDue } from './backupPolicy';

/**
 * Backups to the person's own Supabase Storage (spec: Backup & restore).
 * Point-in-time copies, separate from live sync: the way back after a lost
 * phone or a bad import.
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
  if (typeof navigator !== 'undefined' && (navigator as { onLine?: boolean }).onLine === false) throw new CloudError('Connect to the internet to use backups.', 'NETWORK');
  return u;
}


/** Blob to bytes, also where Blob has no arrayBuffer() (older React Native). */
async function blobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Could not read the backup'));
    r.readAsDataURL(blob);
  });
  return fromBase64(dataUrl.slice(dataUrl.indexOf(',') + 1));
}

async function dataFingerprint(): Promise<string> {
  const tables = [db.friends, db.friendTransactions, db.groups, db.groupMembers, db.expenses, db.comments] as const;
  const parts: Record<string, { count: number; newest: number }> = {};
  for (const t of tables) {
    const rows = (await t.toArray()) as { updatedAt: number }[];
    parts[t.name] = { count: rows.length, newest: rows.reduce((m, r) => Math.max(m, r.updatedAt), 0) };
  }
  return fingerprint(parts);
}

type Row = { id: string; created_at: string; size_bytes: number; device_name: string; pinned: boolean; kind: 'manual' | 'auto'; counts: Record<string, number> };
const toInfo = (r: Row): BackupInfo => ({ id: r.id, createdAt: r.created_at, sizeBytes: r.size_bytes, deviceName: r.device_name, pinned: r.pinned, kind: r.kind, counts: r.counts ?? {} });

export async function listBackups(): Promise<BackupInfo[]> {
  requireUser();
  const sb = await getSupabase();
  const { data, error } = await sb.from('backups').select('id, created_at, size_bytes, device_name, pinned, kind, counts').order('created_at', { ascending: false });
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');
  return (data as Row[]).map(toInfo);
}

export async function createBackup(kind: 'manual' | 'auto' = 'manual'): Promise<BackupInfo> {
  const user = requireUser();
  const bundle = await exportAll();
  const settings = useSettings.getState();
  const file: BackupFile = { kind: 'fairshare-backup', v: 1, createdAt: new Date().toISOString(), deviceName: deviceName(), bundle };
  if (settings.backupIncludeAttachments) {
    const out: BackupAttachment[] = [];
    for (const { uri: _uri, ...meta } of await db.attachments.toArray()) {
      try {
        out.push({ ...meta, data: await attachmentData({ ...meta, uri: _uri }) });
      } catch {
        // A receipt whose file is gone is left out rather than failing the backup.
      }
    }
    file.attachments = out;
  }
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
    .select('id, created_at, size_bytes, device_name, pinned, kind, counts')
    .single();
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');

  const path = `${user.id}/${id}.json.gz`;
  const up = await sb.storage.from('backups').upload(path, gz.slice().buffer, { contentType: 'application/gzip', upsert: false });
  if (!up.error) {
    await sb.from('backups').update({ storage_path: path }).eq('id', id);
  } else {
    // Storage unavailable: keep the backup in the database instead.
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
  return toInfo(data);
}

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
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');
}

export async function setBackupPinned(id: string, pinned: boolean): Promise<void> {
  requireUser();
  const sb = await getSupabase();
  const { error } = await sb.from('backups').update({ pinned }).eq('id', id);
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');
}

export async function downloadBackup(id: string): Promise<BackupFile> {
  requireUser();
  const sb = await getSupabase();
  const { data: row, error } = await sb.from('backups').select('storage_path, chunk_count').eq('id', id).single();
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');
  const meta: { storage_path: string | null; chunk_count: number } = row;
  let gz: Uint8Array;
  if (meta.storage_path) {
    const dl = await sb.storage.from('backups').download(meta.storage_path);
    if (dl.error) throw new CloudError('The backup file couldn’t be downloaded.', 'STORAGE');
    gz = await blobBytes(dl.data);
  } else {
    const { data, error: e2 } = await sb.from('backup_chunks').select('idx, data').eq('backup_id', id).order('idx');
    if (e2) throw new CloudError(e2.message, e2.code ?? 'UNKNOWN');
    const parts = (data as { data: string }[]).map((c) => fromByteaHex(c.data));
    gz = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      gz.set(p, at);
      at += p.length;
    }
  }
  return decodeBackup(gz);
}

export interface RestorePlan {
  file: BackupFile;
  preview: ImportPreview;
  /** What this device holds now, for the "your device has…" line. */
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
 * Applies a backup. Always saves the current data first: as a file the person
 * keeps, and as an automatic copy on the device (spec §6.4).
 */
export async function applyRestore(plan: RestorePlan, mode: 'merge' | 'replace'): Promise<void> {
  const before = await exportAll();
  await downloadExport(before).catch(() => undefined);
  await takeSafetyExport('Before restoring a backup');
  const kept = mode === 'replace' && !plan.file.attachments ? await db.attachments.toArray() : [];
  await importBundle(plan.file.bundle, mode);
  const atts = plan.file.attachments ? plan.file.attachments.map(attachmentFromBackup) : kept;
  if (atts.length) {
    // Keep receipts only for rows that exist after the restore.
    const owners = new Set([...(await db.friendTransactions.toCollection().primaryKeys()), ...(await db.expenses.toCollection().primaryKeys())]);
    await db.attachments.bulkPut(atts.filter((a) => owners.has(a.ownerId)));
  }
  // The pull cursor describes the data from before the restore: rows synced
  // since the backup was taken would never come back. Pull everything again.
  for (const k of await db.meta.toCollection().primaryKeys()) if (String(k).startsWith('sync.cursor:')) await db.meta.delete(k);
  void import('@/sync/controller').then((m) => m.requestSync('full', 0)).catch(() => undefined);
  void logActivity({ kind: 'backup.restore', title: mode === 'replace' ? 'Replaced data with a backup' : 'Merged a backup', subtitle: `From ${plan.file.deviceName}` });
}

let autoRunning = false;
/** Runs after a sync when the schedule says a backup is due and data changed. */
export async function maybeAutoBackup(): Promise<void> {
  const { backupSchedule } = useSettings.getState();
  if (autoRunning || backupSchedule === 'manual' || !useAuth.getState().user) return;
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
