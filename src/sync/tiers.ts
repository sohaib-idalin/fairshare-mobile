import { db } from '@/data/db';
import { exportAll } from '@/data/dataio';
import { logActivity } from '@/data/activity';
import { uuidv7, getDeviceId } from '@/domain/ids';
import { useSettings } from '@/features/settings/store';
import { useAuth } from '@/cloud/auth';
import { CloudError, rpc } from '@/cloud/client';
import { publicOrigin } from '@/cloud/config';
import { supabaseTransport } from '@/cloud/transport';
import type { Envelope, GroupMember } from '@/domain/types';
import { applyRemote, cursorKey, demoteFriend, demoteGroup } from './engine';
import { rekeyFriend, rekeyGroup } from './rekey';
import { privateFriendOut, privateTxnOut, msToIso, type WireContext } from './wire';
import { syncNow, useSync } from './controller';
import type { PushOp, WireRow } from './types';

/**
 * Moving data between tiers (spec: Tier transitions). Every move takes an
 * automatic JSON export first and is lossless: going back to Local always
 * keeps a full copy on the device. Ids are kept, except when something that
 * was in the cloud before goes back up: then it gets fresh ids (rekey.ts) so
 * it can't collide with what the server still holds under the old ones. The
 * promote functions return the id to use from then on.
 *
 *   Local ⇄ Private      friends only ("Sync to my account" / "Make local-only")
 *   Local/Private → Shared   a friend becomes a pair; a group is shared by invite
 *   Shared → Local       unlink a pair / leave a group, keeping a local copy
 */

function requireUser() {
  const u = useAuth.getState().user;
  if (!u) throw new CloudError('Sign in with Google first.', 'FS_AUTH');
  if (useSync.getState().otherAccount) {
    throw new CloudError('This device has data synced with another account. Sort that out in Settings first.', 'FS_ACCOUNT');
  }
  return u;
}

function ctx(): WireContext {
  const u = requireUser();
  return { uid: u.id, deviceId: getDeviceId(), displayName: useSettings.getState().displayName || u.name || 'You' };
}

function requireOnline(what: string) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new CloudError(`Connect to the internet to ${what}.`, 'NETWORK');
  }
}

/** Keeps the last 5 automatic exports, so any move can be undone by hand. */
export async function takeSafetyExport(reason: string): Promise<void> {
  const bundle = await exportAll();
  await db.safetyExports.add({ id: uuidv7(), createdAt: Date.now(), reason, json: JSON.stringify(bundle) });
  const all = await db.safetyExports.orderBy('createdAt').toArray();
  if (all.length > 5) await db.safetyExports.bulkDelete(all.slice(0, all.length - 5).map((e) => e.id));
}

/** Marks rows as never confirmed by the server, so the engine sends them. */
function unsynced<T extends Envelope>(row: T, tier: Envelope['tier']): T {
  const { syncedUpdatedAt: _drop, ...rest } = row;
  return { ...(rest as T), tier, serverUpdatedAt: null };
}

// ------------------------------------------------------------------ friends
export async function makeFriendPrivate(friendId: string): Promise<string> {
  requireUser();
  const f0 = await db.friends.get(friendId);
  if (!f0 || f0.tier !== 'local') return friendId;
  await takeSafetyExport(`Before syncing ${f0.name} to your account`);
  const id = f0.cloudRetired ? await rekeyFriend(db, friendId) : friendId;
  const f = (await db.friends.get(id))!;
  await db.transaction('rw', db.friends, db.friendTransactions, async () => {
    await db.friends.put(unsynced(f, 'private'));
    const txns = await db.friendTransactions.where('friendId').equals(id).toArray();
    await db.friendTransactions.bulkPut(txns.map((t) => unsynced(t, 'private')));
  });
  void logActivity({ kind: 'tier.change', title: `${f.name} now syncs to your account`, link: `/friends/${id}` });
  void syncNow();
  return id;
}

/** Removes the cloud copy of a Private friend (tombstones), then keeps it as Local. */
async function deletePrivateCopy(friendId: string): Promise<void> {
  const f = await db.friends.get(friendId);
  if (!f || f.tier !== 'private') return;
  const now = new Date().toISOString();
  const txns = await db.friendTransactions.where('friendId').equals(friendId).toArray();
  const tomb = (row: WireRow, env: Envelope): PushOp['row'] => ({ ...row, deleted_at: now, updated_at: Math.max(Date.now(), env.updatedAt + 1), rev: env.rev + 1 });
  const ops: PushOp[] = [
    ...txns.filter((t) => t.serverUpdatedAt != null).map((t) => ({ entity: 'private_txn' as const, id: t.id, base: msToIso(t.serverUpdatedAt), row: tomb(privateTxnOut(t), t) })),
    ...(f.serverUpdatedAt != null ? [{ entity: 'private_friend' as const, id: f.id, base: msToIso(f.serverUpdatedAt), row: tomb(privateFriendOut(f), f) }] : []),
  ];
  if (ops.length) {
    const res = await supabaseTransport.push(ops);
    const bad = res.find((r) => r.status === 'error');
    if (bad && bad.status === 'error') throw new CloudError(bad.error.replace(/^FS_[A-Z_]+:\s*/, ''), bad.code);
  }
  await demoteFriend(db, friendId);
}

export async function makeFriendLocal(friendId: string): Promise<void> {
  requireUser();
  requireOnline('remove the copy in your account');
  const f = await db.friends.get(friendId);
  if (!f || f.tier !== 'private') return;
  await takeSafetyExport(`Before making ${f.name} local-only`);
  await deletePrivateCopy(friendId);
  void logActivity({ kind: 'tier.change', title: `${f.name} is now on this device only`, link: `/friends/${friendId}` });
}

export interface InviteLink {
  token: string;
  url: string;
  expiresAt: string;
}

export async function createInvite(kind: 'pair' | 'group', refId: string, days = 7): Promise<InviteLink> {
  requireOnline('create an invite link');
  const r = await rpc<{ token: string; expires_at: string }>('fs_create_invite', {
    p_kind: kind,
    p_ref_id: refId,
    p_expires_in_days: days,
  });
  return { token: r.token, url: `${publicOrigin()}/join/${r.token}`, expiresAt: r.expires_at };
}

export async function revokeInvites(kind: 'pair' | 'group', refId: string): Promise<number> {
  return rpc<number>('fs_revoke_invites', { p_kind: kind, p_ref_id: refId });
}

/**
 * Shares a friend with the real person: the friend becomes a pair (same id)
 * with you in seat a, its history goes up, and you get a one-time invite link.
 */
export async function shareFriend(friendId: string): Promise<InviteLink & { id: string }> {
  requireUser();
  requireOnline('share');
  const f = await db.friends.get(friendId);
  if (!f) throw new CloudError('That friend no longer exists.', 'FS_GONE');
  if (f.tier === 'shared' && f.pairStatus === 'active') throw new CloudError(`${f.name} has already joined.`, 'FS_ALREADY');
  let id = friendId;
  if (f.tier !== 'shared') {
    await takeSafetyExport(`Before sharing ${f.name}`);
    if (f.tier === 'private') await deletePrivateCopy(friendId);
    if ((await db.friends.get(friendId))?.cloudRetired) id = await rekeyFriend(db, friendId);
    const fresh = (await db.friends.get(id))!;
    await db.transaction('rw', db.friends, db.friendTransactions, async () => {
      await db.friends.put({ ...unsynced(fresh, 'shared'), pairSlot: 'a', pairStatus: 'pending' });
      const txns = await db.friendTransactions.where('friendId').equals(id).toArray();
      await db.friendTransactions.bulkPut(txns.map((t) => unsynced(t, 'shared')));
    });
    void logActivity({ kind: 'share.start', title: `Shared ${f.name}`, subtitle: 'Waiting for them to join', link: `/friends/${id}` });
  }
  await syncNow();
  const after = await db.friends.get(id);
  if (after?.serverUpdatedAt == null) throw new CloudError('Could not reach the server. Try again in a moment.', 'NETWORK');
  return { ...(await createInvite('pair', id)), id };
}

/** Stops sharing a friend. Both people keep their own local copy. */
export async function unlinkFriend(friendId: string): Promise<void> {
  requireUser();
  requireOnline('unlink');
  const f = await db.friends.get(friendId);
  if (!f || f.tier !== 'shared') return;
  await takeSafetyExport(`Before unlinking ${f.name}`);
  if (f.serverUpdatedAt != null) await rpc('fs_unlink_pair', { p_pair_id: friendId });
  await demoteFriend(db, friendId, 'unlinked');
  void logActivity({ kind: 'share.leave', title: `Stopped sharing with ${f.name}`, subtitle: 'Your copy stays on this device', link: `/friends/${friendId}` });
}

// ------------------------------------------------------------------ groups
/** Shares a Local group: you become its owner, everyone else is a seat to claim. */
export async function shareGroup(groupId: string): Promise<InviteLink & { id: string }> {
  const u = requireUser();
  requireOnline('share');
  const g0 = await db.groups.get(groupId);
  if (!g0) throw new CloudError('That group no longer exists.', 'FS_GONE');
  let id = groupId;
  if (g0.tier !== 'shared') {
    await takeSafetyExport(`Before sharing ${g0.name}`);
    if (g0.cloudRetired) id = await rekeyGroup(db, groupId);
    const g = (await db.groups.get(id))!;
    await db.transaction('rw', [db.groups, db.groupMembers, db.expenses], async () => {
      await db.groups.put(unsynced(g, 'shared'));
      const members = await db.groupMembers.where('groupId').equals(id).toArray();
      await db.groupMembers.bulkPut(
        members.map((m): GroupMember => {
          const you = m.kind === 'you';
          return { ...unsynced(m, 'shared'), uid: you ? u.id : null, role: you ? 'owner' : 'member', leftAt: null, ...(you ? { joinedAt: new Date().toISOString() } : {}) };
        }),
      );
      const exps = await db.expenses.where('groupId').equals(id).toArray();
      await db.expenses.bulkPut(exps.map((e) => unsynced(e, 'shared')));
    });
    void logActivity({ kind: 'share.start', title: `Shared ${g.name}`, link: `/groups/${id}` });
  }
  await syncNow();
  const after = await db.groups.get(id);
  if (after?.serverUpdatedAt == null) throw new CloudError('Could not reach the server. Try again in a moment.', 'NETWORK');
  return { ...(await createInvite('group', id)), id };
}

export async function leaveGroup(groupId: string): Promise<void> {
  requireUser();
  requireOnline('leave the group');
  const g = await db.groups.get(groupId);
  if (!g || g.tier !== 'shared') return;
  await takeSafetyExport(`Before leaving ${g.name}`);
  await rpc('fs_leave_group', { p_group_id: groupId });
  await demoteGroup(db, groupId);
  void logActivity({ kind: 'share.leave', title: `Left ${g.name}`, subtitle: 'Your copy stays on this device', link: `/groups/${groupId}` });
}

export async function transferOwnership(groupId: string, memberId: string): Promise<void> {
  requireOnline('change the owner');
  await rpc('fs_reassign_owner', { p_group_id: groupId, p_member_id: memberId });
  await syncNow();
}

// ------------------------------------------------------------------ joining
export interface InvitePreview {
  kind: 'pair' | 'group';
  state: 'ok' | 'revoked' | 'expired' | 'used' | 'used_by_you';
  title: string;
  inviter_name: string;
  expires_at: string;
  emoji?: string | null;
  currency?: string;
  pair_id?: string;
  group_id?: string;
  is_sharer?: boolean;
  already_member?: boolean;
  member_count?: number;
  seats?: { member_id: string; display_name: string; claimed: boolean; expense_count: number }[];
}

export function previewInvite(token: string): Promise<InvitePreview> {
  return rpc<InvitePreview>('fs_invite_preview', { p_token: token });
}

/** After joining, pull everything visible (older rows are behind the cursor). */
async function fullPull(): Promise<void> {
  const u = requireUser();
  await db.meta.delete(cursorKey(u.id));
  await syncNow();
}

export async function acceptPairInvite(token: string): Promise<string> {
  const c = ctx();
  const pair = await rpc<WireRow>('fs_redeem_pair_invite', { p_token: token, p_display_name: c.displayName });
  await applyRemote(db, c, 'pair', pair);
  await fullPull();
  const f = await db.friends.get(pair.id);
  void logActivity({ kind: 'share.join', title: `You now share balances with ${f?.name ?? 'a friend'}`, link: `/friends/${pair.id}` });
  return pair.id;
}

export async function claimGroupSeat(token: string, memberId: string, groupId: string): Promise<string> {
  await rpc('fs_claim_group_member', { p_token: token, p_member_id: memberId });
  return afterGroupJoin(groupId);
}

export async function joinGroupAsNew(token: string, name: string, groupId: string): Promise<string> {
  await rpc('fs_join_group_as_new', { p_token: token, p_display_name: name });
  return afterGroupJoin(groupId);
}

async function afterGroupJoin(groupId: string): Promise<string> {
  await fullPull();
  const g = await db.groups.get(groupId);
  void logActivity({ kind: 'share.join', title: `Joined ${g?.name ?? 'a group'}`, link: `/groups/${groupId}` });
  return groupId;
}

// ------------------------------------------------------------------ account
/**
 * Turns everything synced on this device into Local data, keeping every row.
 * Used when a different account signs in, or when someone signs out and wants
 * nothing tied to the old account.
 */
export async function keepEverythingLocal(): Promise<void> {
  await takeSafetyExport('Before keeping synced data on this device only');
  for (const f of await db.friends.toArray()) if (f.tier !== 'local') await demoteFriend(db, f.id, f.tier === 'shared' ? 'unlinked' : undefined);
  for (const g of await db.groups.toArray()) if (g.tier !== 'local') await demoteGroup(db, g.id);
  await db.outbox.clear();
  await db.meta.delete('sync.owner');
}

/**
 * Removes everything that belongs to the account from this device (its copy
 * stays in the cloud), keeping Local data. Takes a safety export first.
 */
export async function removeSyncedData(): Promise<void> {
  await takeSafetyExport('Before removing synced data from this device');
  const friendIds = (await db.friends.toArray()).filter((f) => f.tier !== 'local').map((f) => f.id);
  const groupIds = (await db.groups.toArray()).filter((g) => g.tier !== 'local').map((g) => g.id);
  await db.transaction('rw', [db.friends, db.friendTransactions, db.groups, db.groupMembers, db.expenses, db.comments, db.attachments, db.outbox, db.meta], async () => {
    const txIds = (await db.friendTransactions.where('friendId').anyOf(friendIds).primaryKeys());
    const expenseIds = (await db.expenses.where('groupId').anyOf(groupIds).primaryKeys());
    await db.attachments.where('ownerId').anyOf([...txIds, ...expenseIds]).delete();
    await db.friendTransactions.bulkDelete(txIds);
    await db.friends.bulkDelete(friendIds);
    await db.comments.where('groupId').anyOf(groupIds).delete();
    await db.expenses.bulkDelete(expenseIds);
    await db.groupMembers.where('groupId').anyOf(groupIds).delete();
    await db.groups.bulkDelete(groupIds);
    // Local group members linked to a friend that is gone lose the link.
    await db.groupMembers.filter((m) => !!m.linkedFriendId && friendIds.includes(m.linkedFriendId)).modify((m) => { delete m.linkedFriendId; });
    await db.outbox.clear();
    for (const k of await db.meta.toCollection().primaryKeys()) if (String(k).startsWith('sync.') || String(k).startsWith('backup.') || k === 'public.hasLinks') await db.meta.delete(k);
  });
}
