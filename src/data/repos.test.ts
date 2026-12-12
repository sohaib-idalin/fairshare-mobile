import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { addExpense, addTransaction, createFriend, createGroup, deleteFriend } from './repos';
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
});
