import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { addExpense, addTransaction, createFriend, createGroup, deleteExpense, deleteFriend, deleteGroup, deleteTransaction, purgeOldTrash, restoreFriend, restoreGroup } from './repos';
import { combinedNetFor } from './select';
import { computeSplit } from '@/domain/split';
import type { AppData } from './useData';

/** The ported repositories running on the mobile store (memory backend). */

async function snapshot(): Promise<AppData> {
  return {
    friends: await db.friends.toArray(),
    transactions: await db.friendTransactions.toArray(),
    groups: await db.groups.toArray(),
    members: await db.groupMembers.toArray(),
    expenses: await db.expenses.toArray(),
  };
}

describe('repositories on the mobile store', () => {
  beforeEach(async () => {
    await db.deleteAll();
  });

  it('keeps friend names unique', async () => {
    expect((await createFriend({ name: 'Sara' })).ok).toBe(true);
    const dup = await createFriend({ name: '  sara ' });
    expect(dup.ok).toBe(false);
  });

  it('combines direct and group balances for a friend', async () => {
    const sara = await createFriend({ name: 'Sara' });
    if (!sara.ok) throw new Error('setup');
    await addTransaction({ friendId: sara.value.id, type: 'give', amountMinor: 8000, currency: 'MAD', occurredOn: '2026-12-01' });

    const trip = await createGroup(
      { name: 'Trip', currency: 'MAD', members: [{ displayName: 'Sara', kind: 'friend', linkedFriendId: sara.value.id }] },
      'You',
    );
    if (!trip.ok) throw new Error('setup');
    const members = await db.groupMembers.where('groupId').equals(trip.value.id).toArray();
    const you = members.find((m) => m.kind === 'you')!;
    const her = members.find((m) => m.kind === 'friend')!;
    const { shares } = computeSplit({ method: 'equal', total: 28000, participantIds: [you.id, her.id] });
    await addExpense({
      groupId: trip.value.id,
      type: 'expense',
      title: 'Hotel',
      occurredOn: '2026-12-02',
      currency: 'MAD',
      amountMinor: 28000,
      splitMethod: 'equal',
      payers: [{ memberId: you.id, amountMinor: 28000 }],
      splits: Object.entries(shares).map(([memberId, shareMinor]) => ({ memberId, shareMinor })),
    });

    const data = await snapshot();
    // Sara owes 80 directly + 140 from the hotel = 220 MAD.
    expect(combinedNetFor(data, sara.value.id)).toEqual({ MAD: 22000 });
  });

  it('refuses to delete a friend who is still in a group', async () => {
    const sara = await createFriend({ name: 'Sara' });
    if (!sara.ok) throw new Error('setup');
    await createGroup({ name: 'Flat', currency: 'MAD', members: [{ displayName: 'Sara', kind: 'friend', linkedFriendId: sara.value.id }] }, 'You');
    const r = await deleteFriend(sara.value.id);
    expect(r.ok).toBe(false);
  });

  it('restoring a friend brings back only what was deleted with them', async () => {
    const sara = await createFriend({ name: 'Sara' });
    if (!sara.ok) throw new Error('setup');
    const keep = await addTransaction({ friendId: sara.value.id, type: 'give', amountMinor: 1000, currency: 'MAD', occurredOn: '2026-12-01' });
    const gone = await addTransaction({ friendId: sara.value.id, type: 'give', amountMinor: 500, currency: 'MAD', occurredOn: '2026-12-02' });
    await deleteTransaction(gone.id);
    const goneAt = (await db.friendTransactions.get(gone.id))!.deletedAt;
    await new Promise((r) => setTimeout(r, 5));
    expect((await deleteFriend(sara.value.id)).ok).toBe(true);
    // The earlier delete keeps its own time.
    expect((await db.friendTransactions.get(gone.id))!.deletedAt).toBe(goneAt);
    expect((await restoreFriend(sara.value.id)).ok).toBe(true);
    expect((await db.friendTransactions.get(keep.id))!.deletedAt).toBeNull();
    expect((await db.friendTransactions.get(gone.id))!.deletedAt).toBe(goneAt);
  });

  it('restoring a group brings back only what was deleted with it', async () => {
    const trip = await createGroup({ name: 'Trip', currency: 'MAD', members: [] }, 'You');
    if (!trip.ok) throw new Error('setup');
    const [you] = await db.groupMembers.where('groupId').equals(trip.value.id).toArray();
    const base = { groupId: trip.value.id, type: 'expense' as const, occurredOn: '2026-12-02', currency: 'MAD', amountMinor: 1000, splitMethod: 'equal' as const, payers: [{ memberId: you!.id, amountMinor: 1000 }], splits: [{ memberId: you!.id, shareMinor: 1000 }] };
    const keep = await addExpense({ ...base, title: 'Taxi' });
    const gone = await addExpense({ ...base, title: 'Snacks' });
    await deleteExpense(gone.id);
    await new Promise((r) => setTimeout(r, 5));
    await deleteGroup(trip.value.id);
    expect((await restoreGroup(trip.value.id)).ok).toBe(true);
    expect((await db.expenses.get(keep.id))!.deletedAt).toBeNull();
    expect((await db.expenses.get(gone.id))!.deletedAt).not.toBeNull();
  });

  it('empties Trash after 90 days but keeps deletes the server hasn’t seen yet', async () => {
    const old = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString();
    const a = await createFriend({ name: 'Old local' });
    const b = await createFriend({ name: 'Old cloud' });
    const c = await createFriend({ name: 'Recent' });
    if (!a.ok || !b.ok || !c.ok) throw new Error('setup');
    const t = await addTransaction({ friendId: c.value.id, type: 'give', amountMinor: 100, currency: 'MAD', occurredOn: '2026-12-01' });
    await db.friends.put({ ...(await db.friends.get(a.value.id))!, deletedAt: old });
    const cloud = (await db.friends.get(b.value.id))!;
    await db.friends.put({ ...cloud, tier: 'private', deletedAt: old, syncedUpdatedAt: cloud.updatedAt - 1 });
    await db.friendTransactions.put({ ...t, deletedAt: old });
    await purgeOldTrash();
    expect(await db.friends.get(a.value.id)).toBeUndefined();
    expect(await db.friends.get(b.value.id)).toBeDefined();
    expect(await db.friends.get(c.value.id)).toBeDefined();
    expect(await db.friendTransactions.get(t.id)).toBeUndefined();
  });
});
