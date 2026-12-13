import type { FairShareDB } from '@/data/db';
import type {
  ActivityEntry,
  EditChange,
  Envelope,
  ExpenseComment,
  Friend,
  FriendTransaction,
  GroupMember,
} from '@/domain/types';
import { uuidv7 } from '@/domain/ids';
import { normalizeName } from '@/data/names';
import { formatMinor } from '@/domain/money';
import {
  commentIn,
  commentOut,
  envelopeIn,
  expenseIn,
  expenseOut,
  groupIn,
  groupOut,
  memberIn,
  memberOut,
  msToIso,
  pairFacts,
  pairOut,
  pairTxnIn,
  pairTxnOut,
  privateFriendIn,
  privateFriendOut,
  privateTxnIn,
  privateTxnOut,
  ENTITY_LABEL,
  type Slot,
  type WireContext,
} from './wire';
import {
  ENTITY_ORDER,
  type Entity,
  type OutboxEntry,
  type PullResult,
  type PushOp,
  type PushResult,
  type SyncTransport,
  type WireRow,
} from './types';
import { backoffMs, isTransientError } from './backoff';

/**
 * The sync engine: push local edits, pull remote ones. Stateless apart from
 * the database it is given, so tests run it against an in-memory Dexie and a
 * fake server (see engine.test.ts).
 *
 * The outbox is implicit: a row in a synced tier whose `updatedAt` differs from
 * its `syncedUpdatedAt` has an edit to push. Pushing reads the row as it is at
 * that moment, so several quick edits coalesce into one write, and a crash can
 * never lose a queued edit because the queue is the data itself.
 */

export const PUSH_BATCH = 50;
/** Re-read this much before the last cursor, so rows committed late are not missed. */
export const PULL_OVERLAP_MS = 10_000;

type Table = 'friends' | 'friendTransactions' | 'groups' | 'groupMembers' | 'expenses' | 'comments';

export interface PendingOp {
  op: PushOp;
  table: Table;
  updatedAt: number;
}

export interface PushSummary {
  applied: number;
  rejected: number;
  failed: number;
  remaining: number;
}

export interface PullSummary {
  applied: number;
  skipped: number;
  demoted: string[];
}

const isPending = (r: Envelope): boolean => r.updatedAt !== r.syncedUpdatedAt;

export const cursorKey = (uid: string): string => `sync.cursor:${uid}`;

// ================================================================= push
export async function collectPending(db: FairShareDB, ctx: WireContext, now = Date.now()): Promise<PendingOp[]> {
  const [friends, txns, groups, members, expenses, comments, problems] = await Promise.all([
    db.friends.toArray(),
    db.friendTransactions.toArray(),
    db.groups.toArray(),
    db.groupMembers.toArray(),
    db.expenses.toArray(),
    db.comments.toArray(),
    db.outbox.toArray(),
  ]);
  const friendById = new Map(friends.map((f) => [f.id, f]));
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const problem = new Map(problems.map((p) => [p.key, p]));
  const out: PendingOp[] = [];

  const add = (entity: Entity, table: Table, row: Envelope & { id: string }, wire: WireRow) => {
    const p = problem.get(`${entity}:${row.id}`);
    if (p && p.updatedAt === row.updatedAt && (p.status === 'failed' || p.nextAttemptAt > now)) return;
    out.push({ op: { entity, id: row.id, base: msToIso(row.serverUpdatedAt), row: wire }, table, updatedAt: row.updatedAt });
  };

  for (const f of friends) {
    if (f.tier === 'private' && isPending(f)) add('private_friend', 'friends', f, privateFriendOut(f));
    // A pair is created once by its sharer; after that its row is server-owned
    // and a local rename or pin is this device's business.
    if (f.tier === 'shared' && f.serverUpdatedAt == null && f.pairSlot !== 'b') add('pair', 'friends', f, pairOut(f, ctx));
  }
  for (const t of txns) {
    const f = friendById.get(t.friendId);
    if (!f || !isPending(t)) continue;
    if (f.tier === 'private') add('private_txn', 'friendTransactions', t, privateTxnOut(t));
    else if (f.tier === 'shared' && f.pairStatus !== 'unlinked') {
      add('pair_txn', 'friendTransactions', t, pairTxnOut(t, f.pairSlot ?? 'a'));
    }
  }
  for (const g of groups) if (g.tier === 'shared' && isPending(g)) add('group', 'groups', g, groupOut(g));
  for (const m of members) {
    if (groupById.get(m.groupId)?.tier === 'shared' && isPending(m)) add('member', 'groupMembers', m, memberOut(m));
  }
  for (const e of expenses) {
    if (groupById.get(e.groupId)?.tier === 'shared' && isPending(e)) add('expense', 'expenses', e, expenseOut(e));
  }
  for (const c of comments) {
    if (groupById.get(c.groupId)?.tier === 'shared' && isPending(c)) add('comment', 'comments', c, commentOut(c));
  }
  out.sort((a, b) => ENTITY_ORDER.indexOf(a.op.entity) - ENTITY_ORDER.indexOf(b.op.entity));
  return out;
}

export async function pendingCount(db: FairShareDB, ctx: WireContext): Promise<number> {
  return (await collectPending(db, ctx, Number.POSITIVE_INFINITY)).length;
}

export async function push(db: FairShareDB, transport: SyncTransport, ctx: WireContext, now = Date.now()): Promise<PushSummary> {
  const pending = await collectPending(db, ctx, now);
  const summary: PushSummary = { applied: 0, rejected: 0, failed: 0, remaining: 0 };
  for (let i = 0; i < pending.length; i += PUSH_BATCH) {
    const batch = pending.slice(i, i + PUSH_BATCH);
    const results = await transport.push(batch.map((p) => p.op)); // network errors propagate
    for (let j = 0; j < batch.length; j++) {
      const sent = batch[j]!;
      const res = results[j];
      const key = `${sent.op.entity}:${sent.op.id}`;
      if (!res) continue;
      if (res.status === 'applied') {
        summary.applied++;
        await markPushed(db, sent, res.row);
        await db.outbox.delete(key);
      } else if (res.status === 'rejected') {
        summary.rejected++;
        await applyRemote(db, ctx, sent.op.entity, res.row, { force: true, loser: sent });
        await db.outbox.delete(key);
      } else {
        const err = res as Extract<PushResult, { status: 'error' }>;
        summary.failed++;
        const prev = await db.outbox.get(key);
        const attempts = (prev?.updatedAt === sent.updatedAt ? prev.attempts : 0) + 1;
        const transient = isTransientError(err.code);
        const entry: OutboxEntry = {
          key,
          entity: sent.op.entity,
          id: sent.op.id,
          status: transient && attempts < 8 ? 'retrying' : 'failed',
          attempts,
          code: err.code,
          error: err.error,
          nextAttemptAt: now + backoffMs(attempts),
          updatedAt: sent.updatedAt,
        };
        await db.outbox.put(entry);
      }
    }
  }
  summary.remaining = (await collectPending(db, ctx, now)).length;
  return summary;
}

async function markPushed(db: FairShareDB, sent: PendingOp, row: WireRow): Promise<void> {
  const serverUpdatedAt = typeof row.server_updated_at === 'string' ? Date.parse(row.server_updated_at) : null;
  const table = db.table(sent.table);
  await db.transaction('rw', table, async () => {
    const cur = (await table.get(sent.op.id)) as (Envelope & Friend) | undefined;
    if (!cur) return;
    const patch: Partial<Envelope & Friend> = { serverUpdatedAt, syncedUpdatedAt: sent.updatedAt };
    if (sent.op.entity === 'pair') {
      patch.pairSlot = 'a';
      patch.pairStatus = (row.status as Friend['pairStatus']) ?? 'pending';
    }
    await table.put({ ...cur, ...patch });
  });
}

// ================================================================= pull
export async function pull(db: FairShareDB, transport: SyncTransport, ctx: WireContext): Promise<PullSummary> {
  const key = cursorKey(ctx.uid);
  const summary: PullSummary = { applied: 0, skipped: 0, demoted: [] };
  let since: string | null = null;
  for (let page = 0; page < 100; page++) {
    const stored = (await db.meta.get(key))?.value as string | undefined;
    // Only the first page looks back PULL_OVERLAP_MS (to catch commits that
    // landed late). Later pages continue from the server's cursor, which
    // already re-reads the last millisecond of a full page; looking back on
    // every page would re-read the same rows forever when more than one
    // page's worth was written inside the overlap window.
    if (page === 0) since = stored ? new Date(Date.parse(stored) - PULL_OVERLAP_MS).toISOString() : null;
    else since = stored ?? null;
    const res = await transport.pull(since);
    for (const entity of ENTITY_ORDER) {
      const rows = (res[entity] as WireRow[] | undefined) ?? [];
      for (const w of rows) {
        if (await applyRemote(db, ctx, entity, w)) summary.applied++;
        else summary.skipped++;
      }
    }
    await db.meta.put({ key, value: res.cursor });
    if (res.more && since !== null && Date.parse(res.cursor) <= Date.parse(since)) break; // no progress: try next cycle
    if (!res.more) {
      summary.demoted = await demoteLostAccess(db, res);
      break;
    }
  }
  return summary;
}

interface ApplyOpts {
  /** The server rejected our push: take its row even though ours is pending. */
  force?: boolean;
  loser?: PendingOp;
}

/** Applies one server row. Returns false when a pending local edit wins for now. */
export async function applyRemote(db: FairShareDB, ctx: WireContext, entity: Entity, w: WireRow, opts: ApplyOpts = {}): Promise<boolean> {
  if (await belongsElsewhere(db, entity, w)) return true;
  switch (entity) {
    case 'private_friend': {
      const local = await db.friends.get(w.id);
      if (local && isPending(local) && !opts.force) return false;
      let next = privateFriendIn(w);
      if (!local) next = { ...next, name: await uniqueFriendName(db, next.name, next.id) };
      await db.friends.put(next);
      if (opts.loser && local) await noteConflict(db, entity, local.name, next.lastEditedBy.displayName);
      return true;
    }
    case 'private_txn': {
      const local = await db.friendTransactions.get(w.id);
      if (local && isPending(local) && !opts.force) return false;
      const next = privateTxnIn(w);
      await db.friendTransactions.put(next);
      if (opts.loser && local) await noteTxnConflict(db, local, next);
      return true;
    }
    case 'pair': {
      const local = await db.friends.get(w.id);
      const facts = pairFacts(w, ctx.uid);
      if (local) {
        await db.friends.put({
          ...local,
          ...facts,
          tier: 'shared',
          serverUpdatedAt: typeof w.server_updated_at === 'string' ? Date.parse(w.server_updated_at) : local.serverUpdatedAt,
        });
      } else {
        const env = envelopeIn(w, 'shared');
        const friend: Friend = {
          id: w.id,
          name: await uniqueFriendName(db, facts.peerName || 'Friend', w.id),
          archived: false,
          pinned: false,
          ...facts,
          ...env,
        };
        await db.friends.put(friend);
      }
      return true;
    }
    case 'pair_txn': {
      const local = await db.friendTransactions.get(w.id);
      if (local && isPending(local) && !opts.force) return false;
      const friend = await db.friends.get(String(w.pair_id));
      const slot: Slot = friend?.pairSlot ?? 'a';
      const next = pairTxnIn(w, slot);
      await db.friendTransactions.put(next);
      if (opts.loser && local) await noteTxnConflict(db, local, next);
      return true;
    }
    case 'group': {
      const local = await db.groups.get(w.id);
      if (local && isPending(local) && !opts.force) return false;
      let next = groupIn(w, local);
      next = { ...next, name: await uniqueGroupName(db, next.name, next.id) };
      await db.groups.put(next);
      if (opts.loser && local) await noteConflict(db, entity, local.name, next.lastEditedBy.displayName);
      return true;
    }
    case 'member': {
      const local = await db.groupMembers.get(w.id);
      if (local && isPending(local) && !opts.force) return false;
      let next: GroupMember = memberIn(w, ctx.uid, local);
      if (next.kind === 'friend' && !next.linkedFriendId && !next.deletedAt) {
        next = { ...next, linkedFriendId: await linkOrCreateFriend(db, next.displayName) };
      }
      await db.groupMembers.put(next);
      return true;
    }
    case 'expense': {
      const local = await db.expenses.get(w.id);
      if (local && isPending(local) && !opts.force) return false;
      const next = expenseIn(w);
      await db.expenses.put(next);
      if (opts.loser && local) {
        await noteConflict(db, entity, local.title || 'an expense', next.lastEditedBy.displayName);
        await recordConflictEdit(db, 'expense', local.id, local.amountMinor, next.amountMinor, local.currency, next.lastEditedBy.displayName);
      }
      return true;
    }
    case 'comment': {
      const local = await db.comments.get(w.id);
      if (local && isPending(local) && !opts.force) return false;
      const next: ExpenseComment = commentIn(w);
      await db.comments.put(next);
      return true;
    }
  }
}

const EXPECTED_TIER: Record<Entity, Envelope['tier']> = {
  private_friend: 'private',
  private_txn: 'private',
  pair: 'shared',
  pair_txn: 'shared',
  group: 'shared',
  member: 'shared',
  expense: 'shared',
  comment: 'shared',
};

/**
 * True when a server row must not touch this device: its friend or group is
 * held here in another tier (moved back to Local, or promoted from Private to
 * Shared, so the old cloud copy is history), or it is a tombstone for a row we
 * never had. Without this, a tombstone or an unlinked pair arriving inside the
 * pull overlap would overwrite the local copy.
 */
async function belongsElsewhere(db: FairShareDB, entity: Entity, w: WireRow): Promise<boolean> {
  let owner: Envelope | undefined;
  let self: Envelope | undefined;
  switch (entity) {
    case 'private_friend':
    case 'pair':
      owner = self = await db.friends.get(w.id);
      break;
    case 'private_txn':
      self = await db.friendTransactions.get(w.id);
      owner = await db.friends.get(String(w.friend_id));
      break;
    case 'pair_txn':
      self = await db.friendTransactions.get(w.id);
      owner = await db.friends.get(String(w.pair_id));
      break;
    case 'group':
      owner = self = await db.groups.get(w.id);
      break;
    case 'member':
      self = await db.groupMembers.get(w.id);
      owner = await db.groups.get(String(w.group_id));
      break;
    case 'expense':
      self = await db.expenses.get(w.id);
      owner = await db.groups.get(String(w.group_id));
      break;
    case 'comment':
      self = await db.comments.get(w.id);
      owner = await db.groups.get(String(w.group_id));
      break;
  }
  if (owner && owner.tier !== EXPECTED_TIER[entity]) return true;
  if (!self && w.deleted_at != null) return true;
  return false;
}

/**
 * The server no longer lists a pair or group for us (unlinked, we left, or
 * someone removed us). Keep everything as a Local copy: nothing is lost.
 */
async function demoteLostAccess(db: FairShareDB, res: PullResult): Promise<string[]> {
  const pairs = new Set(res.memberships.pairs);
  const groups = new Set(res.memberships.groups);
  const demoted: string[] = [];
  for (const f of (await db.friends.toArray()).filter((x) => x.tier === 'shared')) {
    if (f.serverUpdatedAt == null || pairs.has(f.id) || f.deletedAt) continue;
    await demoteFriend(db, f.id, 'unlinked');
    demoted.push(f.name);
  }
  for (const g of (await db.groups.toArray()).filter((x) => x.tier === 'shared')) {
    if (g.serverUpdatedAt == null || groups.has(g.id) || g.deletedAt) continue;
    await demoteGroup(db, g.id);
    demoted.push(g.name);
  }
  for (const name of demoted) {
    await addActivity(db, {
      kind: 'share.leave',
      title: `${name} is no longer shared`,
      subtitle: 'Your copy stays on this device',
    });
  }
  return demoted;
}

const LOCAL_ENVELOPE = { tier: 'local' as const, serverUpdatedAt: null };

function toLocal<T extends Envelope>(row: T): T {
  const { syncedUpdatedAt: _drop, ...rest } = row;
  return { ...(rest as T), ...LOCAL_ENVELOPE, cloudRetired: true };
}

export async function demoteFriend(db: FairShareDB, friendId: string, pairStatus?: Friend['pairStatus']): Promise<void> {
  await db.transaction('rw', db.friends, db.friendTransactions, async () => {
    const f = await db.friends.get(friendId);
    if (!f) return;
    await db.friends.put({ ...toLocal(f), ...(pairStatus ? { pairStatus } : {}) });
    const txns = await db.friendTransactions.where('friendId').equals(friendId).toArray();
    await db.friendTransactions.bulkPut(txns.map(toLocal));
  });
}

export async function demoteGroup(db: FairShareDB, groupId: string): Promise<void> {
  await db.transaction('rw', [db.groups, db.groupMembers, db.expenses, db.comments], async () => {
    const g = await db.groups.get(groupId);
    if (!g) return;
    await db.groups.put(toLocal(g));
    const members = await db.groupMembers.where('groupId').equals(groupId).toArray();
    await db.groupMembers.bulkPut(members.map(toLocal));
    const exps = await db.expenses.where('groupId').equals(groupId).toArray();
    await db.expenses.bulkPut(exps.map(toLocal));
    await db.comments.where('groupId').equals(groupId).delete();
  });
}

// ================================================================= helpers
async function uniqueFriendName(db: FairShareDB, name: string, selfId: string): Promise<string> {
  const rows = (await db.friends.toArray()).filter((f) => f.id !== selfId && !f.deletedAt);
  return uniqueName(rows.map((r) => r.name), name || 'Friend');
}

async function uniqueGroupName(db: FairShareDB, name: string, selfId: string): Promise<string> {
  const rows = (await db.groups.toArray()).filter((g) => g.id !== selfId && !g.deletedAt);
  return uniqueName(rows.map((r) => r.name), name || 'Group');
}

/** "Sara" → "Sara (2)" → "Sara (3)", against names already used locally. */
export function uniqueName(taken: string[], name: string): string {
  const used = new Set(taken.map(normalizeName));
  if (!used.has(normalizeName(name))) return name;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${name} (${i})`;
    if (!used.has(normalizeName(candidate))) return candidate;
  }
  return `${name} (${uuidv7().slice(-4)})`;
}

/** A group member who is not you must map to one of your friends. */
async function linkOrCreateFriend(db: FairShareDB, displayName: string): Promise<string> {
  const key = normalizeName(displayName);
  const friends = await db.friends.toArray();
  const match = friends.find((f) => !f.deletedAt && normalizeName(f.name) === key);
  if (match) return match.id;
  const now = Date.now();
  const friend: Friend = {
    id: uuidv7(),
    name: displayName || 'Friend',
    archived: false,
    pinned: false,
    createdAt: new Date(now).toISOString(),
    updatedAt: now,
    serverUpdatedAt: null,
    deletedAt: null,
    rev: 1,
    lastEditedBy: { deviceId: 'sync', displayName: '' },
    tier: 'local',
  };
  await db.friends.add(friend);
  return friend.id;
}

async function addActivity(db: FairShareDB, e: Omit<ActivityEntry, 'id' | 'ts'>): Promise<void> {
  await db.activity.add({ id: uuidv7(), ts: Date.now(), ...e });
}

async function noteConflict(db: FairShareDB, entity: Entity, what: string, winner: string): Promise<void> {
  await addActivity(db, {
    kind: 'sync.conflict',
    title: `Your change to ${ENTITY_LABEL[entity]} “${what}” was replaced`,
    subtitle: winner ? `${winner} changed it at the same time` : 'It was changed elsewhere at the same time',
  });
}

async function noteTxnConflict(db: FairShareDB, loser: FriendTransaction, winner: FriendTransaction): Promise<void> {
  await addActivity(db, {
    kind: 'sync.conflict',
    title: 'Your change to a transaction was replaced',
    subtitle: winner.lastEditedBy.displayName ? `${winner.lastEditedBy.displayName} changed it at the same time` : 'It was changed elsewhere at the same time',
    link: `/friends/${winner.friendId}`,
  });
  await recordConflictEdit(db, 'friendTxn', loser.id, loser.amountMinor, winner.amountMinor, loser.currency, winner.lastEditedBy.displayName);
}

/** Keeps the losing version in the item's edit history, so it can be re-entered. */
async function recordConflictEdit(
  db: FairShareDB,
  entityType: 'friendTxn' | 'expense',
  entityId: string,
  fromMinor: number,
  toMinor: number,
  currency: string,
  by: string,
): Promise<void> {
  const fmt = (m: number) => formatMinor(m, currency, undefined, { signDisplay: 'never' });
  const changes: EditChange[] = [{ field: 'conflict', from: `your version: ${fmt(fromMinor)}`, to: `kept: ${fmt(toMinor)}` }];
  await db.editHistory.add({ id: uuidv7(), entityType, entityId, ts: Date.now(), by: by || 'Sync', changes });
}

