import type { AppData } from './useData';
import type { Expense, FriendTransaction, Group, GroupMember } from '@/domain/types';
import {
  directFriendNet,
  friendGroupLines,
  groupMemberNets,
  groupSettlePlan,
  mergeCurrencyMaps,
  nonZero,
  type CurrencyMap,
  type FriendGroupLine,
} from '@/domain/balance';

/** Framework-free selectors deriving the UI's numbers from raw entities. */

export const notDeleted = <T extends { deletedAt: string | null }>(x: T): boolean => !x.deletedAt;

export function activeFriends(data: AppData) {
  return data.friends.filter((f) => notDeleted(f) && !f.archived);
}

export function activeGroups(data: AppData) {
  return data.groups.filter((g) => notDeleted(g) && !g.archived);
}

export function archivedFriends(data: AppData) {
  return data.friends.filter((f) => notDeleted(f) && f.archived);
}

export function archivedGroups(data: AppData) {
  return data.groups.filter((g) => notDeleted(g) && g.archived);
}

/**
 * ---------- Lifecycle rules (NORMATIVE) ----------
 *
 * One invariant drives all of this:
 *
 *   **An active group (not archived, not deleted) requires every friend-linked
 *   member of it to be active too.**
 *
 * plus: archiving means "this is finished", so it requires being settled.
 *
 * | Action          | Precondition                                   | Cascade                     |
 * | --------------- | ---------------------------------------------- | --------------------------- |
 * | Archive group   | every member settled                           | —                           |
 * | Unarchive group | —                                              | un-archive its friends      |
 * | Delete group    | —                                              | —                           |
 * | Restore group   | —                                              | restore its deleted friends |
 * | Archive friend  | settled + every linked group archived/deleted  | —                           |
 * | Unarchive friend| —                                              | —                           |
 * | Delete friend   | every linked group deleted                     | —                           |
 * | Restore friend  | —                                              | —                           |
 *
 * Deleting is never blocked by a balance — it is the escape hatch, guarded by a
 * typed confirmation instead.
 *
 * Each `*Blocker` returns `null` when the action is allowed, otherwise the
 * reason to show the user. Repositories refuse on a non-null blocker and the UI
 * disables the control with the same text, so the two can never disagree.
 */

/** Groups (not deleted) with a member linked to this friend — archived ones included. */
export function friendLinkedGroups(data: AppData, friendId: string): Group[] {
  return data.groups.filter(
    (g) => notDeleted(g) && data.members.some((m) => m.groupId === g.id && m.linkedFriendId === friendId),
  );
}

/** Active (non-archived, non-deleted) groups linking this friend. */
export function friendActiveGroups(data: AppData, friendId: string): Group[] {
  return friendLinkedGroups(data, friendId).filter((g) => !g.archived);
}

const list = (names: string[]): string =>
  names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

export function archiveGroupBlocker(data: AppData, groupId: string): string | null {
  const unsettled = memberNetRows(data, groupId).filter((r) => Object.keys(r.net).length > 0);
  if (unsettled.length === 0) return null;
  return `Settle up first — ${list(unsettled.map((r) => r.member.displayName))} ${
    unsettled.length === 1 ? 'still has' : 'still have'
  } a balance in this group.`;
}

export function archiveFriendBlocker(data: AppData, friendId: string): string | null {
  const active = friendActiveGroups(data, friendId);
  if (active.length > 0) {
    return `Archive or delete ${list(active.map((g) => g.name))} first — you can't archive someone who's in an active group.`;
  }
  // Every linked group is archived (so settled) or deleted, which means the
  // combined net here is exactly the direct balance.
  if (Object.keys(combinedNetFor(data, friendId)).length > 0) {
    return 'Settle up first — you still have an outstanding balance with them.';
  }
  return null;
}

export function deleteFriendBlocker(data: AppData, friendId: string): string | null {
  const friend = data.friends.find((f) => f.id === friendId);
  if (friend?.tier === 'shared' && friend.pairStatus !== 'unlinked') {
    return `Stop sharing with ${friend.name} first. Deleting would remove the history for them too.`;
  }
  const linked = friendLinkedGroups(data, friendId);
  if (linked.length === 0) return null;
  // Archived groups still hold this person's history and can be un-archived,
  // so they block deletion even though they don't block archiving.
  return `Delete ${list(linked.map((g) => g.name))} first — ${
    linked.length === 1 ? 'that group still has' : 'those groups still have'
  } their history.`;
}

/** Shared groups belong to everyone in them: only the owner may delete one. */
export function deleteGroupBlocker(data: AppData, groupId: string): string | null {
  const group = data.groups.find((g) => g.id === groupId);
  if (group?.tier !== 'shared') return null;
  const you = youMember(data, groupId);
  return you?.role === 'owner' ? null : 'Only the owner can delete a shared group. You can leave it instead.';
}

export function canArchiveGroup(data: AppData, groupId: string): boolean {
  return archiveGroupBlocker(data, groupId) === null;
}

export function canArchiveFriend(data: AppData, friendId: string): boolean {
  return archiveFriendBlocker(data, friendId) === null;
}

export function canDeleteFriend(data: AppData, friendId: string): boolean {
  return deleteFriendBlocker(data, friendId) === null;
}

/**
 * A group's members in member order: id order, which (UUIDv7) is the order they
 * were added. Splits give rounding remainders by this order, so it must not
 * depend on how the store happens to return rows.
 */
// ---------- Indexes ----------
// Each screen asks for a group's expenses or a friend's transactions many times
// per render (once per row, once per total). Filtering and sorting the whole
// table each time was the app's slowest work, so each table is grouped once and
// the result is kept for as long as that table's array is unchanged. The data
// layer swaps an array only when its table changes. Results are shared: callers
// must copy before changing one in place.

function indexBy<T, K extends string>(
  cache: WeakMap<T[], Map<K, T[]>>,
  list: T[],
  keyOf: (x: T) => K | undefined,
  keep: (x: T) => boolean,
  order: (a: T, b: T) => number,
): Map<K, T[]> {
  let hit = cache.get(list);
  if (!hit) {
    hit = new Map();
    for (const x of list) {
      const k = keyOf(x);
      if (k === undefined || !keep(x)) continue;
      const bucket = hit.get(k);
      if (bucket) bucket.push(x);
      else hit.set(k, [x]);
    }
    for (const bucket of hit.values()) bucket.sort(order);
    cache.set(list, hit);
  }
  return hit;
}

const newestFirst = (a: { occurredOn: string; updatedAt: number }, b: { occurredOn: string; updatedAt: number }) =>
  a.occurredOn < b.occurredOn ? 1 : a.occurredOn > b.occurredOn ? -1 : b.updatedAt - a.updatedAt;

const membersIdx = new WeakMap<GroupMember[], Map<string, GroupMember[]>>();
const expensesIdx = new WeakMap<Expense[], Map<string, Expense[]>>();
const txnsIdx = new WeakMap<FriendTransaction[], Map<string, FriendTransaction[]>>();
const netsIdx = new WeakMap<Expense[], ReturnType<typeof groupMemberNets>>();
const NO_MEMBERS: GroupMember[] = [];
const NO_EXPENSES: Expense[] = [];
const NO_TXNS: FriendTransaction[] = [];

function membersOf(data: AppData, groupId: string): GroupMember[] {
  return (
    indexBy(membersIdx, data.members, (m) => m.groupId, (m) => !m.deletedAt, (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).get(groupId) ??
    NO_MEMBERS
  );
}

const planIdx = new WeakMap<Expense[], ReturnType<typeof groupSettlePlan>>();

/** The group's settle plan, worked out once per expense list. */
function planOf(exps: Expense[]) {
  let hit = planIdx.get(exps);
  if (!hit) {
    hit = groupSettlePlan(exps);
    planIdx.set(exps, hit);
  }
  return hit;
}

/** Same as the domain's friendGroupSettleNet, reading the shared plan. */
function settleNetFrom(plan: ReturnType<typeof groupSettlePlan>, youId: string, friendMemberId: string): CurrencyMap {
  const out: CurrencyMap = {};
  for (const t of plan) {
    if (t.from === friendMemberId && t.to === youId) out[t.currency] = (out[t.currency] ?? 0) + t.amount;
    else if (t.from === youId && t.to === friendMemberId) out[t.currency] = (out[t.currency] ?? 0) - t.amount;
  }
  return nonZero(out);
}

/** Member balances for one group's expense list, worked out once per list. */
function netsOf(exps: Expense[]) {
  let hit = netsIdx.get(exps);
  if (!hit) {
    hit = groupMemberNets(exps);
    netsIdx.set(exps, hit);
  }
  return hit;
}

export function groupMembers(data: AppData, groupId: string): GroupMember[] {
  return [...membersOf(data, groupId)];
}

export function youMember(data: AppData, groupId: string): GroupMember | undefined {
  return membersOf(data, groupId).find((m) => m.kind === 'you');
}

export function groupExpenses(data: AppData, groupId: string): Expense[] {
  return indexBy(expensesIdx, data.expenses, (e) => e.groupId, notDeleted, newestFirst).get(groupId) ?? NO_EXPENSES;
}

export function friendTxns(data: AppData, friendId: string): FriendTransaction[] {
  return indexBy(txnsIdx, data.transactions, (t) => t.friendId, notDeleted, newestFirst).get(friendId) ?? NO_TXNS;
}

export interface FriendGroupDerived {
  group: Group;
  net: CurrencyMap; // net-to-settle, positive = friend owes you (Option A)
  gross: CurrencyMap; // raw per-expense pairwise (context/explanation)
  lines: FriendGroupLine[];
  youMemberId: string;
  /**
   * Every member of this group linked to the friend. Normally one, but a merge
   * of two duplicate friends who were BOTH in the group leaves two member rows
   * pointing at the survivor — all of them must be summed or money disappears
   * from the friend view.
   */
  friendMemberIds: string[];
}

/**
 * Every non-archived group where both "You" and this friend's member(s) exist and
 * there is a non-zero net to settle. The `net` is the net-to-settle (Option A):
 * it is zero exactly when the friend is settled in the group, so a group
 * settle-up — simplified or not — always clears the friend view too.
 */
const derivedIdx = new WeakMap<AppData, Map<string, FriendGroupDerived[]>>();

export function friendGroupDerived(data: AppData, friendId: string): FriendGroupDerived[] {
  // The same snapshot is asked about the same friend by the row, the totals and
  // the sort; work it out once.
  let byFriend = derivedIdx.get(data);
  if (!byFriend) {
    byFriend = new Map();
    derivedIdx.set(data, byFriend);
  }
  const hit = byFriend.get(friendId);
  if (hit) return hit;
  const out = computeFriendGroupDerived(data, friendId);
  byFriend.set(friendId, out);
  return out;
}

function computeFriendGroupDerived(data: AppData, friendId: string): FriendGroupDerived[] {
  const out: FriendGroupDerived[] = [];
  for (const g of data.groups) {
    if (!notDeleted(g) || g.archived) continue;
    const you = youMember(data, g.id);
    const fms = membersOf(data, g.id).filter((m) => m.linkedFriendId === friendId);
    if (!you || fms.length === 0) continue;
    const exps = groupExpenses(data, g.id);
    const plan = planOf(exps);
    const net = nonZero(mergeCurrencyMaps(...fms.map((fm) => settleNetFrom(plan, you.id, fm.id))));
    if (Object.keys(net).length === 0) continue; // settled between you two → hide
    // The raw pairwise total is the sum of the per-expense lines, so read the
    // expenses once for both.
    const raw = fms.flatMap((fm) => friendGroupLines(exps, you.id, fm.id));
    const gross: CurrencyMap = {};
    for (const l of raw) gross[l.currency] = (gross[l.currency] ?? 0) + l.delta;
    const lines = sumLinesByExpense(raw);
    out.push({ group: g, net, gross: nonZero(gross), lines, youMemberId: you.id, friendMemberIds: fms.map((m) => m.id) });
  }
  return out.sort((a, b) => magnitude(b.net) - magnitude(a.net));
}

/** Collapse per-member lines back to one row per expense (order preserved). */
function sumLinesByExpense(lines: FriendGroupLine[]): FriendGroupLine[] {
  if (lines.length < 2) return lines;
  const byKey = new Map<string, FriendGroupLine>();
  for (const l of lines) {
    const key = `${l.expenseId} ${l.currency}`;
    const hit = byKey.get(key);
    if (hit) hit.delta += l.delta;
    else byKey.set(key, { ...l });
  }
  return [...byKey.values()].filter((l) => l.delta !== 0);
}

export function directNetFor(data: AppData, friendId: string): CurrencyMap {
  return nonZero(directFriendNet(friendTxns(data, friendId)));
}

/** Combined net with a friend = direct + all group-derived, per currency. */
export function combinedNetFor(data: AppData, friendId: string): CurrencyMap {
  const direct = directFriendNet(friendTxns(data, friendId));
  const groups = friendGroupDerived(data, friendId).map((d) => d.net);
  return nonZero(mergeCurrencyMaps(direct, ...groups));
}

/**
 * Rough size of a balance, for ORDERING only.
 *
 * Adds minor units straight across currencies, which is only meaningful when
 * they share a currency — ¥100,000 outranks $700 here despite being worth less.
 * Used for the two secondary sorts in this module, which have no access to the
 * rate table. The user-facing "Balance" sorts on the Friends, Groups and
 * Dashboard lists use `magnitudeIn`/`convertMapTo` instead, which convert first.
 */
export function magnitude(map: CurrencyMap): number {
  return Object.values(map).reduce((s, v) => s + Math.abs(v), 0);
}

// ---------- Trash ----------
export function deletedFriends(data: AppData) {
  return data.friends.filter((f) => f.deletedAt);
}
export function deletedGroups(data: AppData) {
  return data.groups.filter((g) => g.deletedAt);
}
/** Transactions deleted on their own (their friend is still around). */
export function deletedTransactions(data: AppData) {
  const activeFriendIds = new Set(data.friends.filter((f) => !f.deletedAt).map((f) => f.id));
  return data.transactions.filter((t) => t.deletedAt && activeFriendIds.has(t.friendId));
}
/** Expenses deleted on their own (their group is still around). */
export function deletedExpenses(data: AppData) {
  const activeGroupIds = new Set(data.groups.filter((g) => !g.deletedAt).map((g) => g.id));
  return data.expenses.filter((e) => e.deletedAt && activeGroupIds.has(e.groupId));
}
export function trashCount(data: AppData): number {
  return (
    deletedFriends(data).length +
    deletedGroups(data).length +
    deletedTransactions(data).length +
    deletedExpenses(data).length
  );
}

/** Distinct currencies that appear anywhere in the user's data. */
export function usedCurrencies(data: AppData): string[] {
  const set = new Set<string>();
  for (const t of data.transactions) if (!t.deletedAt) set.add(t.currency);
  for (const e of data.expenses) if (!e.deletedAt) set.add(e.currency);
  for (const g of data.groups) if (!g.deletedAt) set.add(g.currency);
  return [...set];
}

/** Your net per currency within a group (positive = you are owed). */
export function yourGroupNet(data: AppData, groupId: string): CurrencyMap {
  const you = youMember(data, groupId);
  if (!you) return {};
  const nets = netsOf(groupExpenses(data, groupId));
  return nonZero(nets[you.id] ?? {});
}

export interface MemberNetRow {
  member: GroupMember;
  net: CurrencyMap;
}

export function memberNetRows(data: AppData, groupId: string): MemberNetRow[] {
  const members = groupMembers(data, groupId);
  const nets = netsOf(groupExpenses(data, groupId));
  return members
    .map((member) => ({ member, net: nonZero(nets[member.id] ?? {}) }))
    .sort((a, b) => magnitude(b.net) - magnitude(a.net));
}

export function memberName(data: AppData, memberId: string): string {
  return data.members.find((m) => m.id === memberId)?.displayName ?? 'Someone';
}

// ---------- Dashboard aggregates ----------
export interface PersonBalance {
  friendId: string;
  name: string;
  color?: string | undefined;
  net: CurrencyMap; // combined
}

export function allPeopleBalances(data: AppData): PersonBalance[] {
  return activeFriends(data)
    .map((f) => ({ friendId: f.id, name: f.name, color: f.avatarColor, net: combinedNetFor(data, f.id) }))
    .filter((p) => Object.keys(p.net).length > 0);
}

/** Overall totals: I owe / owed to me / net, per currency. */
export interface Totals {
  net: CurrencyMap;
  owed: CurrencyMap; // positive amounts owed to you
  owe: CurrencyMap; // positive amounts you owe
}

export function overallTotals(data: AppData): Totals {
  const people = allPeopleBalances(data);
  const net: CurrencyMap = {};
  const owed: CurrencyMap = {};
  const owe: CurrencyMap = {};
  for (const p of people) {
    for (const [cur, v] of Object.entries(p.net)) {
      net[cur] = (net[cur] ?? 0) + v;
      if (v > 0) owed[cur] = (owed[cur] ?? 0) + v;
      else if (v < 0) owe[cur] = (owe[cur] ?? 0) - v;
    }
  }
  return { net: nonZero(net), owed: nonZero(owed), owe: nonZero(owe) };
}

/** Net from direct friend-to-friend transactions only (all friends), per currency. */
export function directOnlyTotals(data: AppData): CurrencyMap {
  const out: CurrencyMap = {};
  for (const f of activeFriends(data)) {
    for (const [cur, v] of Object.entries(directNetFor(data, f.id))) out[cur] = (out[cur] ?? 0) + v;
  }
  return nonZero(out);
}

/** Net that group balances surface against your friends only, per currency. */
export function groupsSurfacedTotals(data: AppData): CurrencyMap {
  const out: CurrencyMap = {};
  for (const f of activeFriends(data)) {
    for (const d of friendGroupDerived(data, f.id)) {
      for (const [cur, v] of Object.entries(d.net)) out[cur] = (out[cur] ?? 0) + v;
    }
  }
  return nonZero(out);
}

/** Your true net across ALL active groups (every member, incl. non-friends). */
export function allGroupsNet(data: AppData): CurrencyMap {
  const out: CurrencyMap = {};
  for (const g of activeGroups(data)) {
    for (const [cur, v] of Object.entries(yourGroupNet(data, g.id))) out[cur] = (out[cur] ?? 0) + v;
  }
  return nonZero(out);
}
