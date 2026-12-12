import { db } from './db';
import { newEnvelope, touchEnvelope } from './envelope';
import { uuidv7 } from '@/domain/ids';
import { logActivity } from './activity';
import { purgeAttachmentsFor } from './attachments';
import { recordEdit } from './extras';
import { formatMinor } from '@/domain/money';
import { getCategory } from '@/shared/lib/categories';
import {
  archiveFriendBlocker,
  archiveGroupBlocker,
  deleteFriendBlocker,
  deleteGroupBlocker,
} from './select';
import { isNameTaken, friendNameTakenMessage, groupNameTakenMessage } from './names';
import type { AppData } from './useData';
import type {
  EditChange,
  Envelope,
  Expense,
  ExpenseComment,
  Friend,
  FriendTransaction,
  Group,
  GroupMember,
} from '@/domain/types';

/**
 * The outcome of a guarded lifecycle action. `reason` is user-facing copy — the
 * very same string the UI shows on the disabled control.
 */
export type Guarded = { ok: true } | { ok: false; reason: string };

/** A guarded action that also returns what it created. */
export type GuardedValue<T> = { ok: true; value: T } | { ok: false; reason: string };

/**
 * Name-uniqueness guards.
 *
 * Enforced here rather than only in the forms, for the same reason the archive
 * and delete rules are: the repository is the one path every caller shares, so
 * an import, a restore-from-Trash, a merge or an undo cannot slip past a check
 * that only exists on a submit button.
 */
export async function friendNameConflict(name: string, exceptId?: string): Promise<string | null> {
  const rows = await db.friends.toArray();
  return isNameTaken(rows, name, exceptId) ? friendNameTakenMessage(name) : null;
}

export async function groupNameConflict(name: string, exceptId?: string): Promise<string | null> {
  const rows = await db.groups.toArray();
  return isNameTaken(rows, name, exceptId) ? groupNameTakenMessage(name) : null;
}

/**
 * Read the whole local store into the shape the selectors expect. The datasets
 * are single-player and small, and this keeps the lifecycle rules defined in
 * exactly ONE place (`data/select.ts`) instead of being re-derived here.
 */
async function snapshot(): Promise<AppData> {
  const [friends, transactions, groups, members, expenses] = await Promise.all([
    db.friends.toArray(),
    db.friendTransactions.toArray(),
    db.groups.toArray(),
    db.groupMembers.toArray(),
    db.expenses.toArray(),
  ]);
  return { friends, transactions, groups, members, expenses };
}

/**
 * Repositories: the ONE API per entity. Features never branch on tier — the
 * repository would (currently everything is local tier). Soft-delete everywhere
 * (deletedAt tombstone) so an Undo is always possible.
 */

// ---------- Friends ----------
export interface FriendInput {
  name: string;
  note?: string;
  avatarColor?: string;
  phone?: string;
  defaultCurrency?: string;
}

export async function createFriend(input: FriendInput): Promise<GuardedValue<Friend>> {
  const conflict = await friendNameConflict(input.name);
  if (conflict) return { ok: false, reason: conflict };
  const friend: Friend = {
    id: uuidv7(),
    name: input.name.trim(),
    archived: false,
    pinned: false,
    ...clean(input, ['name']),
    ...newEnvelope(),
  };
  await db.friends.add(friend);
  void logActivity({ kind: 'friend.add', title: `Added ${friend.name}`, link: `/friends/${friend.id}` });
  return { ok: true, value: friend };
}

export async function updateFriend(
  id: string,
  patch: Partial<FriendInput> & { archived?: boolean; pinned?: boolean },
): Promise<Guarded> {
  const existing = await db.friends.get(id);
  if (!existing) return { ok: true };
  if (patch.name !== undefined) {
    const conflict = await friendNameConflict(patch.name, id);
    if (conflict) return { ok: false, reason: conflict };
  }
  const next = touchEnvelope({ ...existing, ...cleanPatch(patch) });
  await db.friends.put(next);
  return { ok: true };
}

export async function deleteFriend(id: string): Promise<Guarded> {
  const blocker = deleteFriendBlocker(await snapshot(), id);
  if (blocker) return { ok: false, reason: blocker };
  const now = new Date().toISOString();
  let name: string | undefined;
  await db.transaction('rw', db.friends, db.friendTransactions, async () => {
    const f = await db.friends.get(id);
    if (f) {
      name = f.name;
      await db.friends.put({ ...touchEnvelope(f), deletedAt: now });
    }
    // Only live rows get this delete's time. Rows deleted earlier keep their own
    // time, so restoring the friend doesn't bring them back.
    const txns = await db.friendTransactions.where('friendId').equals(id).toArray();
    for (const t of txns) if (!t.deletedAt) await db.friendTransactions.put({ ...touchEnvelope(t), deletedAt: now });
  });
  if (name) {
    void logActivity({ kind: 'friend.delete', title: `Deleted ${name}`, subtitle: 'Restorable from Trash' });
  }
  return { ok: true };
}

export async function restoreFriend(id: string): Promise<Guarded> {
  const f = await db.friends.get(id);
  if (!f) return { ok: true };
  // The name was free while this row sat in Trash, so someone may have taken it
  // since. Restoring would put two identical friends in every picker.
  const conflict = await friendNameConflict(f.name, id);
  if (conflict) return { ok: false, reason: `${conflict} Rename one of them first.` };
  await db.transaction('rw', db.friends, db.friendTransactions, async () => {
    const deletedAt = f.deletedAt;
    await db.friends.put({ ...touchEnvelope(f), deletedAt: null });
    // Bring back only what went to Trash with the friend, not transactions that
    // were deleted one by one before that.
    const txns = await db.friendTransactions.where('friendId').equals(id).toArray();
    for (const t of txns) if (t.deletedAt && t.deletedAt === deletedAt) await db.friendTransactions.put({ ...touchEnvelope(t), deletedAt: null });
  });
  return { ok: true };
}

/**
 * Merge `mergedId` into `survivorId`: move all direct transactions and group
 * member-links to the survivor, then soft-delete the merged friend. Lossless and
 * reversible from Trash. `survivorName` optionally renames the survivor.
 */
export async function mergeFriends(
  survivorId: string,
  mergedId: string,
  survivorName?: string,
): Promise<Guarded> {
  if (survivorId === mergedId) return { ok: true };
  {
    const [a, b] = await Promise.all([db.friends.get(survivorId), db.friends.get(mergedId)]);
    if (a?.tier === 'shared' || b?.tier === 'shared') {
      return { ok: false, reason: 'A friend you share with someone can’t be merged. Unlink them first.' };
    }
    if (a && b && a.tier !== b.tier) {
      return { ok: false, reason: 'Both friends need the same sync setting before they can be merged.' };
    }
  }
  if (survivorName && survivorName.trim()) {
    // The merged friend is tombstoned by this same transaction, so its name is
    // not a conflict — exclude it as well as the survivor.
    const rows = (await db.friends.toArray()).filter((f) => f.id !== mergedId);
    if (isNameTaken(rows, survivorName, survivorId)) {
      return { ok: false, reason: friendNameTakenMessage(survivorName) };
    }
  }
  const now = new Date().toISOString();
  await db.transaction('rw', db.friends, db.friendTransactions, db.groupMembers, async () => {
    const survivor = await db.friends.get(survivorId);
    const merged = await db.friends.get(mergedId);
    if (!survivor || !merged) return;
    // Move direct transactions.
    const txns = await db.friendTransactions.where('friendId').equals(mergedId).toArray();
    for (const t of txns) await db.friendTransactions.put(touchEnvelope({ ...t, friendId: survivorId }));
    // Re-point any group members linked to the merged friend.
    const linked = await db.groupMembers.where('linkedFriendId').equals(mergedId).toArray();
    for (const m of linked) await db.groupMembers.put({ ...m, linkedFriendId: survivorId });
    // Optionally rename the survivor.
    if (survivorName && survivorName.trim() && survivorName.trim() !== survivor.name) {
      await db.friends.put(touchEnvelope({ ...survivor, name: survivorName.trim() }));
    }
    // Tombstone the merged record (kept in Trash for undo).
    await db.friends.put({ ...touchEnvelope(merged), deletedAt: now });
  });
  const survivor = await db.friends.get(survivorId);
  void logActivity({
    kind: 'friend.merge',
    title: `Merged duplicates into ${survivor?.name ?? 'a friend'}`,
    link: `/friends/${survivorId}`,
  });
  return { ok: true };
}

// ---------- Friend transactions ----------
export interface TransactionInput {
  friendId: string;
  type: FriendTransaction['type'];
  settlementPayer?: 'you' | 'friend';
  amountMinor: number;
  currency: string;
  occurredOn: string;
  note?: string;
  category?: string;
}

export async function addTransaction(input: TransactionInput): Promise<FriendTransaction> {
  const txn: FriendTransaction = {
    id: uuidv7(),
    friendId: input.friendId,
    type: input.type,
    amountMinor: input.amountMinor,
    currency: input.currency,
    occurredOn: input.occurredOn,
    ...clean(input, ['friendId', 'type', 'amountMinor', 'currency', 'occurredOn']),
    ...newEnvelope(),
  };
  const friend = await db.friends.get(txn.friendId);
  txn.tier = friend?.tier ?? 'local';
  await db.friendTransactions.add(txn);
  const who = friend?.name ?? 'a friend';
  void logActivity({
    kind: txn.type === 'settlement' ? 'txn.settle' : 'txn.add',
    title:
      txn.type === 'settlement'
        ? `Settled up with ${who}`
        : txn.type === 'give'
          ? `You paid ${who}`
          : `${who} paid you`,
    ...(txn.note ? { subtitle: txn.note } : {}),
    amountMinor: txn.amountMinor,
    currency: txn.currency,
    link: `/friends/${txn.friendId}`,
  });
  return txn;
}

export async function updateTransaction(id: string, patch: Partial<TransactionInput>): Promise<void> {
  const existing = await db.friendTransactions.get(id);
  if (!existing) return;
  const next = touchEnvelope({ ...existing, ...cleanPatch(patch) });
  await db.friendTransactions.put(next);
  void recordEdit('friendTxn', id, txnChanges(existing, next), next.lastEditedBy.displayName);
}

function txnChanges(a: FriendTransaction, b: FriendTransaction): EditChange[] {
  const out: EditChange[] = [];
  if (a.amountMinor !== b.amountMinor) out.push({ field: 'amount', from: formatMinor(a.amountMinor, a.currency, undefined, { signDisplay: 'never' }), to: formatMinor(b.amountMinor, b.currency, undefined, { signDisplay: 'never' }) });
  if (a.currency !== b.currency) out.push({ field: 'currency', from: a.currency, to: b.currency });
  if (a.type !== b.type) out.push({ field: 'type', from: a.type, to: b.type });
  if (a.occurredOn !== b.occurredOn) out.push({ field: 'date', from: a.occurredOn, to: b.occurredOn });
  if ((a.note ?? '') !== (b.note ?? '')) out.push({ field: 'note', from: a.note || '—', to: b.note || '—' });
  return out;
}

export async function deleteTransaction(id: string): Promise<void> {
  const t = await db.friendTransactions.get(id);
  if (t) await db.friendTransactions.put({ ...touchEnvelope(t), deletedAt: new Date().toISOString() });
}

export async function restoreTransaction(id: string): Promise<void> {
  const t = await db.friendTransactions.get(id);
  if (t) await db.friendTransactions.put({ ...touchEnvelope(t), deletedAt: null });
}

// ---------- Groups & members ----------
export interface MemberInput {
  displayName: string;
  kind: GroupMember['kind'];
  linkedFriendId?: string;
  defaultWeight?: number;
}

export interface GroupInput {
  name: string;
  emoji?: string;
  color?: string;
  currency: string;
  note?: string;
  members: MemberInput[]; // excluding "You" (added automatically)
}

export async function createGroup(input: GroupInput, youName: string): Promise<GuardedValue<Group>> {
  const conflict = await groupNameConflict(input.name);
  if (conflict) return { ok: false, reason: conflict };
  const group: Group = {
    id: uuidv7(),
    name: input.name.trim(),
    currency: input.currency,
    archived: false,
    pinned: false,
    ...clean(input, ['name', 'currency', 'members']),
    ...newEnvelope(),
  };
  const you: GroupMember = {
    id: uuidv7(),
    groupId: group.id,
    displayName: youName,
    kind: 'you',
    defaultWeight: 1,
    role: 'owner',
    ...newEnvelope(),
  };
  const members: GroupMember[] = input.members.map((m) => ({
    id: uuidv7(),
    groupId: group.id,
    displayName: m.displayName.trim(),
    kind: m.kind,
    defaultWeight: m.defaultWeight ?? 1,
    role: 'member',
    ...(m.linkedFriendId ? { linkedFriendId: m.linkedFriendId } : {}),
    ...newEnvelope(),
  }));
  await db.transaction('rw', db.groups, db.groupMembers, async () => {
    await db.groups.add(group);
    await db.groupMembers.bulkAdd([you, ...members]);
  });
  void logActivity({
    kind: 'group.add',
    title: `Created ${group.name}`,
    subtitle: `${members.length + 1} member${members.length ? 's' : ''}`,
    link: `/groups/${group.id}`,
  });
  return { ok: true, value: group };
}

export async function updateGroup(
  id: string,
  patch: Partial<Omit<GroupInput, 'members'>> & { archived?: boolean; pinned?: boolean },
): Promise<Guarded> {
  const existing = await db.groups.get(id);
  if (!existing) return { ok: true };
  if (patch.name !== undefined) {
    const conflict = await groupNameConflict(patch.name, id);
    if (conflict) return { ok: false, reason: conflict };
  }
  await db.groups.put(touchEnvelope({ ...existing, ...cleanPatch(patch) }));
  return { ok: true };
}

/** Archive / unarchive a group. Unarchiving also unarchives any archived
 *  friends linked to its members (per the archive cascade rule). */
export async function setGroupArchived(id: string, archived: boolean): Promise<Guarded> {
  if (archived) {
    const blocker = archiveGroupBlocker(await snapshot(), id);
    if (blocker) return { ok: false, reason: blocker };
  }
  await db.transaction('rw', db.groups, db.groupMembers, db.friends, async () => {
    const g = await db.groups.get(id);
    if (!g) return;
    await db.groups.put(touchEnvelope({ ...g, archived }));
    if (!archived) {
      const members = await db.groupMembers.where('groupId').equals(id).toArray();
      for (const m of members) {
        if (!m.linkedFriendId) continue;
        const f = await db.friends.get(m.linkedFriendId);
        if (f && f.archived) await db.friends.put(touchEnvelope({ ...f, archived: false }));
      }
    }
  });
  return { ok: true };
}

export async function setFriendArchived(id: string, archived: boolean): Promise<Guarded> {
  if (archived) {
    const blocker = archiveFriendBlocker(await snapshot(), id);
    if (blocker) return { ok: false, reason: blocker };
  }
  const f = await db.friends.get(id);
  if (f) await db.friends.put(touchEnvelope({ ...f, archived }));
  return { ok: true };
}

export async function deleteGroup(id: string): Promise<void> {
  if (deleteGroupBlocker(await snapshot(), id)) return;
  const now = new Date().toISOString();
  let name: string | undefined;
  await db.transaction('rw', db.groups, db.expenses, async () => {
    const g = await db.groups.get(id);
    if (g) {
      name = g.name;
      await db.groups.put({ ...touchEnvelope(g), deletedAt: now });
    }
    // As with friends: earlier deletions keep their own time.
    const exps = await db.expenses.where('groupId').equals(id).toArray();
    for (const e of exps) if (!e.deletedAt) await db.expenses.put({ ...touchEnvelope(e), deletedAt: now });
  });
  if (name) {
    void logActivity({ kind: 'group.delete', title: `Deleted ${name}`, subtitle: 'Restorable from Trash' });
  }
}

export async function addMember(groupId: string, m: MemberInput): Promise<GroupMember> {
  const group = await db.groups.get(groupId);
  const member: GroupMember = {
    id: uuidv7(),
    groupId,
    displayName: m.displayName.trim(),
    kind: m.kind,
    defaultWeight: m.defaultWeight ?? 1,
    role: 'member',
    ...(m.linkedFriendId ? { linkedFriendId: m.linkedFriendId } : {}),
    ...newEnvelope(),
    tier: group?.tier ?? 'local',
    ...(group && group.tier !== 'local' ? { uid: null } : {}),
  };
  await db.groupMembers.add(member);
  return member;
}

export async function updateMember(id: string, patch: Partial<MemberInput>): Promise<void> {
  const existing = await db.groupMembers.get(id);
  if (!existing) return;
  const next = { ...existing, ...cleanPatch(patch) };
  // Only the display name and weight travel; a re-link to a local friend is
  // this device's business and must not count as an edit to sync.
  const synced = next.displayName !== existing.displayName || next.defaultWeight !== existing.defaultWeight;
  await db.groupMembers.put(synced ? touchEnvelope(next) : next);
}

/**
 * Removes someone from a group. A synced group keeps a tombstone so the other
 * devices learn about it; a local one just drops the row, as before.
 */
export async function removeMember(id: string): Promise<void> {
  const m = await db.groupMembers.get(id);
  if (!m) return;
  // Someone's account holds this seat: they leave the group themselves.
  if (m.uid && !m.leftAt) return;
  if (m.tier === 'local') await db.groupMembers.delete(id);
  else await db.groupMembers.put({ ...touchEnvelope(m), deletedAt: new Date().toISOString() });
}

// ---------- Expenses ----------
export type ExpenseInput = Omit<Expense, keyof Envelope | 'id'>;

export async function addExpense(input: ExpenseInput): Promise<Expense> {
  const group = await db.groups.get(input.groupId);
  const expense: Expense = { id: uuidv7(), ...input, ...newEnvelope(), tier: group?.tier ?? 'local' };
  await db.expenses.add(expense);
  void logActivity({
    kind: expense.type === 'transfer' ? 'expense.settle' : 'expense.add',
    title:
      expense.type === 'transfer'
        ? `Settlement in ${group?.name ?? 'a group'}`
        : `${expense.title || 'Expense'} in ${group?.name ?? 'a group'}`,
    amountMinor: expense.amountMinor,
    currency: expense.currency,
    link: `/groups/${expense.groupId}`,
  });
  return expense;
}

export async function updateExpense(id: string, patch: Partial<ExpenseInput>): Promise<void> {
  const existing = await db.expenses.get(id);
  if (!existing) return;
  const next = touchEnvelope({ ...existing, ...patch });
  await db.expenses.put(next);
  void recordEdit('expense', id, expenseChanges(existing, next), next.lastEditedBy.displayName);
}

function expenseChanges(a: Expense, b: Expense): EditChange[] {
  const out: EditChange[] = [];
  if (a.amountMinor !== b.amountMinor) out.push({ field: 'amount', from: formatMinor(a.amountMinor, a.currency, undefined, { signDisplay: 'never' }), to: formatMinor(b.amountMinor, b.currency, undefined, { signDisplay: 'never' }) });
  if ((a.title ?? '') !== (b.title ?? '')) out.push({ field: 'title', from: a.title || '—', to: b.title || '—' });
  if ((a.category ?? '') !== (b.category ?? '')) out.push({ field: 'category', from: getCategory(a.category).label, to: getCategory(b.category).label });
  if (a.occurredOn !== b.occurredOn) out.push({ field: 'date', from: a.occurredOn, to: b.occurredOn });
  if (a.splitMethod !== b.splitMethod) out.push({ field: 'split', from: a.splitMethod, to: b.splitMethod });
  if ((a.note ?? '') !== (b.note ?? '')) out.push({ field: 'note', from: a.note || '—', to: b.note || '—' });
  return out;
}

export async function deleteExpense(id: string): Promise<void> {
  const e = await db.expenses.get(id);
  if (e) await db.expenses.put({ ...touchEnvelope(e), deletedAt: new Date().toISOString() });
}

export async function restoreExpense(id: string): Promise<void> {
  const e = await db.expenses.get(id);
  if (e) await db.expenses.put({ ...touchEnvelope(e), deletedAt: null });
}

export async function restoreGroup(id: string): Promise<Guarded> {
  const g0 = await db.groups.get(id);
  if (!g0) return { ok: true };
  const groupConflict = await groupNameConflict(g0.name, id);
  if (groupConflict) return { ok: false, reason: `${groupConflict} Rename one of them first.` };
  // This restore cascades to the group's deleted friends, so their names have to
  // be free too — otherwise the cascade would quietly create a duplicate friend.
  {
    const friends = await db.friends.toArray();
    const members = await db.groupMembers.where('groupId').equals(id).toArray();
    for (const m of members) {
      if (!m.linkedFriendId) continue;
      const f = friends.find((x) => x.id === m.linkedFriendId);
      if (!f || !f.deletedAt) continue;
      if (isNameTaken(friends, f.name, f.id)) {
        return {
          ok: false,
          reason: `${friendNameTakenMessage(f.name)} Restoring this group would bring them back too — rename one of them first.`,
        };
      }
    }
  }
  await db.transaction('rw', db.groups, db.expenses, db.groupMembers, db.friends, async () => {
    const g = await db.groups.get(id);
    const deletedAt = g?.deletedAt ?? null;
    if (g) await db.groups.put({ ...touchEnvelope(g), deletedAt: null });
    // Only the expenses that went to Trash with the group come back.
    const exps = await db.expenses.where('groupId').equals(id).toArray();
    for (const e of exps) if (e.deletedAt && e.deletedAt === deletedAt) await db.expenses.put({ ...touchEnvelope(e), deletedAt: null });
    // A live group may not reference deleted or archived friends, so bring the
    // linked ones back too — the mirror of the un-archive cascade.
    const members = await db.groupMembers.where('groupId').equals(id).toArray();
    for (const m of members) {
      if (!m.linkedFriendId) continue;
      const f = await db.friends.get(m.linkedFriendId);
      if (f && (f.deletedAt || f.archived)) {
        await db.friends.put(touchEnvelope({ ...f, deletedAt: null, archived: false }));
      }
    }
  });
  return { ok: true };
}

// ---------- Trash: permanent purge & retention sweep ----------
export async function purgeFriend(id: string): Promise<void> {
  const txns = await db.friendTransactions.where('friendId').equals(id).primaryKeys();
  await db.transaction('rw', db.friends, db.friendTransactions, async () => {
    await db.friendTransactions.where('friendId').equals(id).delete();
    await db.friends.delete(id);
  });
  for (const t of txns) await purgeAttachmentsFor('friendTxn', t);
}

export async function purgeGroup(id: string): Promise<void> {
  const exps = await db.expenses.where('groupId').equals(id).primaryKeys();
  await db.transaction('rw', db.groups, db.groupMembers, db.expenses, async () => {
    await db.expenses.where('groupId').equals(id).delete();
    await db.groupMembers.where('groupId').equals(id).delete();
    await db.groups.delete(id);
  });
  for (const e of exps) await purgeAttachmentsFor('expense', e);
}

export async function purgeTransaction(id: string): Promise<void> {
  await db.friendTransactions.delete(id);
  await purgeAttachmentsFor('friendTxn', id);
}

export async function purgeExpense(id: string): Promise<void> {
  await db.expenses.delete(id);
  await purgeAttachmentsFor('expense', id);
}

/** Startup sweep: permanently remove tombstones older than `days` (default 90). */
export async function purgeOldTrash(days = 90): Promise<void> {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  // A cloud row whose delete hasn't reached the server yet stays until it has;
  // purging it now would let the next sync bring it back.
  const isOld = (row: Pick<Envelope, 'deletedAt' | 'tier' | 'updatedAt' | 'syncedUpdatedAt'>) =>
    row.deletedAt != null && new Date(row.deletedAt).getTime() < cutoff && (row.tier === 'local' || row.updatedAt === row.syncedUpdatedAt);
  for (const f of await db.friends.toArray()) if (isOld(f)) await purgeFriend(f.id);
  for (const g of await db.groups.toArray()) if (isOld(g)) await purgeGroup(g.id);
  for (const t of await db.friendTransactions.toArray()) if (isOld(t)) await purgeTransaction(t.id);
  for (const e of await db.expenses.toArray()) if (isOld(e)) await purgeExpense(e.id);
}

// ---------- helpers ----------
/** Copy only defined, non-excluded keys (respects exactOptionalPropertyTypes). */
function clean<T extends object>(obj: T, exclude: (keyof T)[]): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj) as [keyof T, unknown][]) {
    if (exclude.includes(k)) continue;
    if (v !== undefined && v !== '') (out[k] as unknown) = v;
  }
  return out;
}

function cleanPatch<T extends object>(patch: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(patch) as [keyof T, unknown][]) {
    if (v !== undefined) (out[k] as unknown) = v;
  }
  return out;
}

// ---------- Comments (shared groups) ----------
/** Matches the server's check on expense_comments.body. */
export const COMMENT_MAX = 1000;

export async function addComment(expenseId: string, body: string, authorUid: string): Promise<ExpenseComment | null> {
  const text = body.trim().slice(0, COMMENT_MAX);
  const expense = await db.expenses.get(expenseId);
  if (!text || !expense || expense.tier !== 'shared') return null;
  const env = newEnvelope();
  const comment: ExpenseComment = {
    id: uuidv7(),
    expenseId,
    groupId: expense.groupId,
    authorUid,
    authorName: env.lastEditedBy.displayName,
    body: text,
    ...env,
    tier: 'shared',
  };
  await db.comments.add(comment);
  return comment;
}

export async function deleteComment(id: string): Promise<void> {
  const c = await db.comments.get(id);
  if (!c) return;
  await db.comments.put({ ...touchEnvelope(c), deletedAt: new Date().toISOString() });
}
