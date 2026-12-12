import { db } from './db';
import { logActivity } from './activity';
import { deleteFriend, deleteGroup } from './repos';
import { uniqueName, type Named } from './names';
import type { Table } from './minidex';
import { newEnvelope } from './envelope';
import { uuidv7 } from '@/domain/ids';
import { format } from 'date-fns';
import { todayISO } from '@/shared/lib/dates';
import { computeSplit } from '@/domain/split';
import type {
  AttachmentOwner,
  CustomCategory,
  Expense,
  ExpenseTemplate,
  ExpenseComment,
  Friend,
  FriendTransaction,
  Group,
  GroupMember,
} from '@/domain/types';

/** v2 adds customCategories + expenseTemplates. v1 bundles still import (both default to []). */
/** 3: group members carry the sync envelope; bundles may hold comments. */
const SCHEMA_VERSION = 3;

export interface ExportBundle {
  app: 'fairshare';
  schemaVersion: number;
  exportedAt: string;
  friends: Friend[];
  friendTransactions: FriendTransaction[];
  groups: Group[];
  groupMembers: GroupMember[];
  expenses: Expense[];
  /** Custom categories must travel with the data — expense rows reference their keys. */
  customCategories?: CustomCategory[];
  expenseTemplates?: ExpenseTemplate[];
  comments?: ExpenseComment[];
}

export async function exportAll(): Promise<ExportBundle> {
  const [friends, friendTransactions, groups, groupMembers, expenses, customCategories, expenseTemplates] =
    await Promise.all([
      db.friends.toArray(),
      db.friendTransactions.toArray(),
      db.groups.toArray(),
      db.groupMembers.toArray(),
      db.expenses.toArray(),
      db.customCategories.toArray(),
      db.expenseTemplates.toArray(),
    ]);
  const comments = await db.comments.toArray();
  return {
    app: 'fairshare',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    friends,
    friendTransactions,
    groups,
    groupMembers,
    expenses,
    customCategories,
    expenseTemplates,
    comments,
  };
}

/**
 * Brings a bundle from any schema version to the current row shapes, and
 * forgets what the server confirmed: after a restore every synced row is
 * offered to the server again and last-writer-wins settles each one.
 */
export function normalizeBundle(bundle: ExportBundle): ExportBundle {
  const unsync = <T extends object>(row: T): T => {
    const { syncedUpdatedAt: _drop, ...rest } = row as T & { syncedUpdatedAt?: number };
    return rest as T;
  };
  const groups = new Map(bundle.groups.map((g) => [g.id, g]));
  const members = bundle.groupMembers.map((m) => {
    if (typeof (m as Partial<GroupMember>).updatedAt === 'number') return unsync(m);
    const g = groups.get(m.groupId);
    return {
      ...m,
      createdAt: g?.createdAt ?? new Date().toISOString(),
      updatedAt: g?.updatedAt ?? Date.now(),
      serverUpdatedAt: null,
      deletedAt: null,
      rev: 1,
      lastEditedBy: { deviceId: 'import', displayName: '' },
      tier: g?.tier ?? 'local',
    };
  });
  return {
    ...bundle,
    friends: bundle.friends.map(unsync),
    friendTransactions: bundle.friendTransactions.map(unsync),
    groups: bundle.groups.map(unsync),
    groupMembers: members,
    expenses: bundle.expenses.map(unsync),
    ...(bundle.comments ? { comments: bundle.comments.map(unsync) } : {}),
  };
}

/** Hands the bundle to the person as a file: a download on web, the share sheet on a phone. */
export function downloadExport(bundle: ExportBundle): Promise<void> {
  return import('@/platform/dataFiles').then((m) => m.saveTextFile(`fairshare-backup-${todayISO()}.json`, JSON.stringify(bundle, null, 2)));
}

export interface ImportPreview {
  friends: number;
  transactions: number;
  groups: number;
  expenses: number;
  conflicts: number;
}

/** Required top-level collections; a bundle missing any of these is malformed. */
const REQUIRED_TABLES = [
  'friends', 'friendTransactions', 'groups', 'groupMembers', 'expenses',
] as const;
/** Absent in v1 bundles — accepted as missing, rejected if present and wrong. */
const OPTIONAL_TABLES = ['customCategories', 'expenseTemplates', 'comments'] as const;

/**
 * Parse and validate an imported backup.
 *
 * The file is untrusted: it is chosen by the user but may be truncated, hand
 * edited, or from another app. Previously only `app` and `friends` were checked,
 * so a bundle missing `expenses` threw a raw TypeError deeper in the preview,
 * and rows without an `id` could reach `bulkPut` and corrupt the store. Every
 * collection is now shape-checked before anything touches the database.
 */
export function parseBundle(text: string): ExportBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('This file is not a FairShare backup.');
  }
  const data = parsed as Record<string, unknown>;
  if (data.app !== 'fairshare') {
    throw new Error('This file is not a FairShare backup.');
  }

  for (const table of REQUIRED_TABLES) {
    if (!Array.isArray(data[table])) {
      throw new Error(`This backup is missing its “${table}” records.`);
    }
  }
  for (const table of OPTIONAL_TABLES) {
    if (data[table] !== undefined && !Array.isArray(data[table])) {
      throw new Error(`This backup has a malformed “${table}” section.`);
    }
  }
  // Every stored record is keyed by a string id; without one Dexie would either
  // reject the write or silently store an unreachable row.
  for (const table of [...REQUIRED_TABLES, ...OPTIONAL_TABLES]) {
    const rows = data[table];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (typeof row !== 'object' || row === null || typeof (row as { id?: unknown }).id !== 'string') {
        throw new Error(`This backup has a malformed record in “${table}”.`);
      }
    }
  }

  checkRows(data, 'friends', (r) => isText(r.name));
  checkRows(data, 'friendTransactions', (r) =>
    isText(r.friendId) && isMinor(r.amountMinor) && isText(r.currency) && ['give', 'receive', 'settlement'].includes(r.type as string),
  );
  checkRows(data, 'groups', (r) => isText(r.name) && isText(r.currency));
  checkRows(data, 'groupMembers', (r) => isText(r.groupId));
  checkRows(data, 'expenses', (r) =>
    isText(r.groupId) &&
    isMinor(r.amountMinor) &&
    isText(r.currency) &&
    Array.isArray(r.payers) &&
    r.payers.every((p: unknown) => isRecord(p) && isText(p.memberId) && isMinor(p.amountMinor)) &&
    Array.isArray(r.splits) &&
    r.splits.every((x: unknown) => isRecord(x) && isText(x.memberId) && isMinor(x.shareMinor)),
  );

  return data as unknown as ExportBundle;
}

// Money and links are checked row by row: a hand-edited amount of "12" or a
// missing split would otherwise import fine and then break every balance.
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isText = (v: unknown): boolean => typeof v === 'string' && v.length > 0;
const isMinor = (v: unknown): boolean => typeof v === 'number' && Number.isSafeInteger(v);
function checkRows(data: Record<string, unknown>, table: string, ok: (row: Record<string, unknown>) => boolean): void {
  const rows = data[table];
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    if (!ok(row as Record<string, unknown>)) throw new Error(`This backup has a malformed record in “${table}”.`);
  }
}

export async function previewImport(bundle: ExportBundle): Promise<ImportPreview> {
  const existingFriendIds = new Set(await db.friends.toCollection().primaryKeys());
  const existingExpenseIds = new Set(await db.expenses.toCollection().primaryKeys());
  let conflicts = 0;
  for (const f of bundle.friends) if (existingFriendIds.has(f.id)) conflicts++;
  for (const e of bundle.expenses) if (existingExpenseIds.has(e.id)) conflicts++;
  return {
    friends: bundle.friends.length,
    transactions: bundle.friendTransactions.length,
    groups: bundle.groups.length,
    expenses: bundle.expenses.length,
    conflicts,
  };
}

/**
 * Import a bundle. mode 'merge' = union by id, last-writer-wins by updatedAt.
 * mode 'replace' = wipe local then load. Always ID-preserving.
 */
/** How many incoming rows had to be renamed to keep names unique. */
export interface ImportResult {
  renamed: number;
}

export async function importBundle(raw: ExportBundle, mode: 'merge' | 'replace'): Promise<ImportResult> {
  const bundle = normalizeBundle(raw);
  const comments = bundle.comments ?? [];
  const categories = bundle.customCategories ?? [];
  const templates = bundle.expenseTemplates ?? [];
  let renamed = 0;
  await db.transaction(
    'rw',
    [
      db.friends, db.friendTransactions, db.groups, db.groupMembers, db.expenses,
      db.customCategories, db.expenseTemplates, db.attachments, db.editHistory, db.comments,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.friends.clear(),
          db.friendTransactions.clear(),
          db.groups.clear(),
          db.groupMembers.clear(),
          db.expenses.clear(),
          db.customCategories.clear(),
          db.expenseTemplates.clear(),
          // Attachments/edit-history belong to entities that no longer exist.
          db.attachments.clear(),
          db.editHistory.clear(),
          db.comments.clear(),
        ]);
        await db.friends.bulkPut(bundle.friends);
        await db.friendTransactions.bulkPut(bundle.friendTransactions);
        await db.groups.bulkPut(bundle.groups);
        await db.groupMembers.bulkPut(bundle.groupMembers);
        await db.expenses.bulkPut(bundle.expenses);
        await db.customCategories.bulkPut(categories);
        await db.expenseTemplates.bulkPut(templates);
        await db.comments.bulkPut(comments);
        return;
      }
      // merge: LWW by updatedAt for enveloped tables. Friends and groups also
      // keep their names unique (see mergeNamed).
      renamed += await mergeNamed(db.friends, bundle.friends);
      await mergeEnveloped(db.friendTransactions, bundle.friendTransactions);
      renamed += await mergeNamed(db.groups, bundle.groups);
      await mergeEnveloped(db.expenses, bundle.expenses);
      await mergeEnveloped(db.groupMembers, bundle.groupMembers);
      await mergeEnveloped(db.comments, comments);
      // Categories/templates are keyed and immutable — add the ones we don't have.
      for (const c of categories) {
        if (!(await db.customCategories.get(c.key))) await db.customCategories.add(c);
      }
      for (const t of templates) {
        if (!(await db.expenseTemplates.get(t.id))) await db.expenseTemplates.add(t);
      }
    },
  );
  return { renamed };
}

async function mergeEnveloped<T extends { id: string; updatedAt: number }>(
  table: Table<T, string>,
  incoming: T[],
): Promise<void> {
  for (const row of incoming) {
    const existing = await table.get(row.id);
    if (!existing || row.updatedAt >= existing.updatedAt) {
      await table.put(row);
    }
  }
}

/**
 * Merge named rows (friends, groups), keeping names unique.
 *
 * A merge is by id, so a backup can carry a *different* person who happens to
 * share a name with someone local. Failing the whole import over that would be
 * hostile, and importing it as-is would break the one-name-one-entity rule the
 * rest of the app relies on — so the incoming row is suffixed "(2)" and the
 * count is reported, leaving the user to merge them properly if they are in
 * fact the same person. Rows that match an existing id are updates, not
 * duplicates, and keep their name.
 */
async function mergeNamed<T extends Named & { id: string; updatedAt: number }>(
  table: Table<T, string>,
  incoming: T[],
): Promise<number> {
  let renamed = 0;
  for (const row of incoming) {
    const existing = await table.get(row.id);
    if (existing && row.updatedAt < existing.updatedAt) continue;
    let next = row;
    if (!row.deletedAt) {
      const rows = await table.toArray();
      const free = uniqueName(rows, row.name, row.id);
      if (free !== row.name) {
        next = { ...row, name: free };
        renamed++;
      }
    }
    await table.put(next);
  }
  return renamed;
}

/**
 * Drop every attachment + edit-history row owned by an entity type. Attachments
 * hold the image blobs, so skipping this would leave the largest part of the
 * user's stored data behind after a "clear" — both a storage and a privacy leak.
 */
async function purgeOwned(ownerType: AttachmentOwner): Promise<void> {
  await db.attachments.where('ownerType').equals(ownerType).delete();
  // entityType alone isn't indexed (only [entityType+entityId]) — filter instead.
  await db.editHistory.filter((e) => e.entityType === ownerType).delete();
}

export async function clearFriends(): Promise<void> {
  await db.transaction('rw', db.friends, db.friendTransactions, async () => {
    await db.friends.clear();
    await db.friendTransactions.clear();
  });
  await purgeOwned('friendTxn');
}

export async function clearGroups(): Promise<void> {
  await db.transaction('rw', db.groups, db.groupMembers, db.expenses, db.expenseTemplates, async () => {
    await db.groups.clear();
    await db.groupMembers.clear();
    await db.expenses.clear();
    await db.expenseTemplates.clear();
  });
  await purgeOwned('expense');
}

/*
 * `clearEverything()` lived here and cleared ten named tables. It was replaced
 * by `resetApp()` in data/reset.ts (2026-07-26), which drops the whole database
 * and every other storage surface. A function called "clear everything" that
 * quietly missed a table, all of localStorage and the share cache was worse
 * than no function at all, so it is gone rather than deprecated.
 */

// ---------- Demo dataset ----------
export interface DemoIds {
  friends: string[];
  groups: string[];
}

export async function seedDemo(youName: string, currency: string): Promise<DemoIds> {
  const daysAgo = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    // Local calendar date: toISOString() is UTC and can land on the wrong day.
    return format(d, 'yyyy-MM-dd');
  };

  // Demo names are suffixed if the user already has a friend by that name —
  // seeding a demo must never fail, and must never create a duplicate.
  const takenFriends = await db.friends.toArray();
  const demoName = (want: string): string => {
    const free = uniqueName(takenFriends, want);
    takenFriends.push({ id: `pending:${free}`, name: free } as Friend);
    return free;
  };
  const sara = mkFriend(demoName('Sara'), currency);
  const youssef = mkFriend(demoName('Youssef'), currency);
  const lina = mkFriend(demoName('Lina'), currency);
  const karim = mkFriend(demoName('Karim'), currency);
  await db.friends.bulkAdd([sara, youssef, lina, karim]);

  await db.friendTransactions.bulkAdd([
    mkTxn(sara.id, 'give', 12000, currency, daysAgo(6), 'Concert tickets'),
    mkTxn(sara.id, 'receive', 4000, currency, daysAgo(3), 'Coffee run'),
    mkTxn(youssef.id, 'give', 8000, currency, daysAgo(9), 'Lunch'),
  ]);

  // Group: Marrakech Trip with You, Sara, Youssef and Karim.
  const group = mkGroup(uniqueName(await db.groups.toArray(), 'Marrakech Trip'), currency, '🏖️');
  const you = mkMember(group.id, youName, 'you', undefined, 'owner');
  const saraM = mkMember(group.id, sara.name, 'friend', sara.id);
  const youssefM = mkMember(group.id, youssef.name, 'friend', youssef.id);
  const karimM = mkMember(group.id, karim.name, 'friend', karim.id);
  await db.groups.add(group);
  await db.groupMembers.bulkAdd([you, saraM, youssefM, karimM]);

  const members = [you.id, saraM.id, youssefM.id, karimM.id];
  await db.expenses.bulkAdd([
    mkExpense(group.id, currency, 'Riad (2 nights)', 'accommodation', daysAgo(5), 80000, [
      { memberId: you.id, amountMinor: 80000 },
    ], members),
    mkExpense(group.id, currency, 'Dinner at Jemaa', 'restaurant', daysAgo(4), 24000, [
      { memberId: saraM.id, amountMinor: 24000 },
    ], members),
    mkExpense(group.id, currency, 'Taxi from airport', 'taxi', daysAgo(5), 15000, [
      { memberId: youssefM.id, amountMinor: 15000 },
    ], [you.id, saraM.id, youssefM.id]),
  ]);
  void logActivity({ kind: 'group.add', title: 'Added demo data', subtitle: `4 friends and ${group.name}`, link: `/groups/${group.id}` });
  return { friends: [sara.id, youssef.id, lina.id, karim.id], groups: [group.id] };
}

/**
 * Remove what a demo added: its groups first, then its friends. They go to
 * Trash like any delete. A demo friend you've since put in one of your own
 * groups stays, and is counted in `kept`.
 */
export async function removeDemo(ids: DemoIds): Promise<{ removed: number; kept: number }> {
  let removed = 0;
  let kept = 0;
  for (const id of ids.groups) {
    const g = await db.groups.get(id);
    if (!g || g.deletedAt) continue;
    await deleteGroup(id);
    const after = await db.groups.get(id);
    if (after?.deletedAt) removed++;
    else kept++;
  }
  for (const id of ids.friends) {
    const f = await db.friends.get(id);
    if (!f || f.deletedAt) continue;
    const r = await deleteFriend(id);
    if (r.ok) removed++;
    else kept++;
  }
  return { removed, kept };
}

function mkFriend(name: string, currency: string): Friend {
  return { id: uuidv7(), name, archived: false, pinned: false, defaultCurrency: currency, ...newEnvelope() };
}
function mkTxn(
  friendId: string,
  type: FriendTransaction['type'],
  amountMinor: number,
  currency: string,
  occurredOn: string,
  note: string,
): FriendTransaction {
  return { id: uuidv7(), friendId, type, amountMinor, currency, occurredOn, note, ...newEnvelope() };
}
function mkGroup(name: string, currency: string, emoji: string): Group {
  return { id: uuidv7(), name, currency, emoji, archived: false, pinned: false, ...newEnvelope() };
}
function mkMember(
  groupId: string,
  displayName: string,
  kind: GroupMember['kind'],
  linkedFriendId?: string,
  role: 'owner' | 'member' = 'member',
): GroupMember {
  return {
    id: uuidv7(),
    groupId,
    displayName,
    kind,
    defaultWeight: 1,
    role,
    ...(linkedFriendId ? { linkedFriendId } : {}),
    ...newEnvelope(),
  };
}
function mkExpense(
  groupId: string,
  currency: string,
  title: string,
  category: string,
  occurredOn: string,
  amountMinor: number,
  payers: { memberId: string; amountMinor: number }[],
  participantIds: string[],
): Expense {
  const { shares } = computeSplit({ method: 'equal', total: amountMinor, participantIds });
  return {
    id: uuidv7(),
    groupId,
    type: 'expense',
    title,
    category,
    occurredOn,
    currency,
    amountMinor,
    splitMethod: 'equal',
    payers,
    splits: participantIds.map((memberId) => ({ memberId, shareMinor: shares[memberId]! })),
    ...newEnvelope(),
  };
}
