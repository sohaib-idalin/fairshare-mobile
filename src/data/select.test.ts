import { describe, expect, it } from 'vitest';
import {
  archiveFriendBlocker, archiveGroupBlocker, canArchiveFriend, canArchiveGroup,
  canDeleteFriend, combinedNetFor, deleteFriendBlocker, friendGroupDerived, groupsSurfacedTotals,
} from './select';
import type { AppData } from './useData';
import type { Envelope, Expense, Friend, FriendTransaction, Group, GroupMember } from '@/domain/types';

/**
 * Selector-level regressions. These guard the Friend↔Group balance model — the
 * one place where a wrong number is a money bug, not a cosmetic one.
 */

const env = (): Envelope => ({
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: 1,
  serverUpdatedAt: null,
  deletedAt: null,
  rev: 1,
  lastEditedBy: { deviceId: 'test', displayName: 'You' },
  tier: 'local',
});

const friend = (id: string, name: string): Friend => ({
  id, name, archived: false, pinned: false, ...env(),
});

const group = (id: string, name: string): Group => ({
  id, name, currency: 'MAD', archived: false, pinned: false, ...env(),
});

const member = (id: string, groupId: string, displayName: string, linkedFriendId?: string): GroupMember => ({
  id,
  groupId,
  displayName,
  kind: linkedFriendId ? 'friend' : 'you',
  defaultWeight: 1,
  role: linkedFriendId ? 'member' : 'owner',
  ...(linkedFriendId ? { linkedFriendId } : {}),
  ...env(),
});

/** "You" pay `total`, split equally between you and `otherIds`. */
const paidByYou = (id: string, groupId: string, youId: string, otherIds: string[], total: number): Expense => {
  const ids = [youId, ...otherIds];
  const each = total / ids.length;
  return {
    id,
    groupId,
    type: 'expense',
    occurredOn: '2026-01-10',
    currency: 'MAD',
    amountMinor: total,
    splitMethod: 'equal',
    payers: [{ memberId: youId, amountMinor: total }],
    splits: ids.map((memberId) => ({ memberId, shareMinor: each })),
    ...env(),
  };
};

describe('friendGroupDerived', () => {
  it('surfaces the pairwise net for a friend-linked member', () => {
    const sara = friend('f-sara', 'Sara');
    const g = group('g1', 'Trip');
    const you = member('m-you', 'g1', 'You');
    const saraM = member('m-sara', 'g1', 'Sara', sara.id);
    const data: AppData = {
      friends: [sara],
      transactions: [],
      groups: [g],
      members: [you, saraM],
      // You paid 300; two people → Sara owes you 150.
      expenses: [paidByYou('e1', 'g1', you.id, [saraM.id], 300)],
    };

    const derived = friendGroupDerived(data, sara.id);
    expect(derived).toHaveLength(1);
    expect(derived[0]!.net).toEqual({ MAD: 150 });
    expect(derived[0]!.friendMemberIds).toEqual([saraM.id]);
  });

  it('sums every member linked to the same friend (post-merge duplicates)', () => {
    // A merge of two duplicate friends who were BOTH members of one group leaves
    // two member rows pointing at the survivor. Both must count, or money
    // silently disappears from the friend view.
    const sara = friend('f-sara', 'Sara');
    const g = group('g1', 'Trip');
    const you = member('m-you', 'g1', 'You');
    const saraA = member('m-sara-a', 'g1', 'Sara', sara.id);
    const saraB = member('m-sara-b', 'g1', 'Sara B', sara.id);
    const data: AppData = {
      friends: [sara],
      transactions: [],
      groups: [g],
      members: [you, saraA, saraB],
      expenses: [
        paidByYou('e1', 'g1', you.id, [saraA.id], 300), // Sara-A owes 150
        paidByYou('e2', 'g1', you.id, [saraB.id], 100), // Sara-B owes 50
      ],
    };

    const derived = friendGroupDerived(data, sara.id);
    expect(derived).toHaveLength(1);
    expect(derived[0]!.net).toEqual({ MAD: 200 });
    expect(derived[0]!.friendMemberIds).toHaveLength(2);
    // One row per expense, not one per member-expense pair.
    expect(derived[0]!.lines.map((l) => l.expenseId).sort()).toEqual(['e1', 'e2']);

    // The aggregates the dashboard and friends list read must agree.
    expect(combinedNetFor(data, sara.id)).toEqual({ MAD: 200 });
    expect(groupsSurfacedTotals(data)).toEqual({ MAD: 200 });
  });

  it('hides a group once the pair is settled', () => {
    const sara = friend('f-sara', 'Sara');
    const g = group('g1', 'Trip');
    const you = member('m-you', 'g1', 'You');
    const saraM = member('m-sara', 'g1', 'Sara', sara.id);
    const data: AppData = {
      friends: [sara],
      transactions: [],
      groups: [g],
      members: [you, saraM],
      expenses: [
        paidByYou('e1', 'g1', you.id, [saraM.id], 300),
        paidByYou('e2', 'g1', saraM.id, [you.id], 300),
      ],
    };
    expect(friendGroupDerived(data, sara.id)).toHaveLength(0);
    expect(combinedNetFor(data, sara.id)).toEqual({});
  });
});

// ---------- Lifecycle rules ----------

const txn = (id: string, friendId: string, minor: number): FriendTransaction => ({
  id, friendId, type: 'give', amountMinor: minor, currency: 'MAD', occurredOn: '2026-01-05', ...env(),
});

/** You + Sara in one group; `total` paid by You and split equally. */
function scenario(total: number, opts: { archived?: boolean; deleted?: boolean } = {}) {
  const sara = friend('f-sara', 'Sara');
  const g = { ...group('g1', 'Trip'), archived: opts.archived ?? false, deletedAt: opts.deleted ? '2026-02-01T00:00:00.000Z' : null };
  const you = member('m-you', 'g1', 'You');
  const saraM = member('m-sara', 'g1', 'Sara', sara.id);
  const data: AppData = {
    friends: [sara],
    transactions: [],
    groups: [g],
    members: [you, saraM],
    expenses: total > 0 ? [paidByYou('e1', 'g1', you.id, [saraM.id], total)] : [],
  };
  return { data, sara, g };
}

describe('archive / delete preconditions', () => {
  it('blocks archiving a group while any member is unsettled', () => {
    const { data } = scenario(300);
    expect(canArchiveGroup(data, 'g1')).toBe(false);
    expect(archiveGroupBlocker(data, 'g1')).toMatch(/Settle up first/);
  });

  it('allows archiving a settled group', () => {
    const { data } = scenario(0);
    expect(canArchiveGroup(data, 'g1')).toBe(true);
    expect(archiveGroupBlocker(data, 'g1')).toBeNull();
  });

  it('blocks archiving a friend who is in an ACTIVE group, even when settled', () => {
    const { data } = scenario(0); // settled, group still active
    expect(canArchiveFriend(data, 'f-sara')).toBe(false);
    expect(archiveFriendBlocker(data, 'f-sara')).toMatch(/Archive or delete Trip first/);
  });

  it('allows archiving a settled friend once every linked group is archived', () => {
    const { data } = scenario(0, { archived: true });
    expect(archiveFriendBlocker(data, 'f-sara')).toBeNull();
  });

  it('blocks archiving a friend with an outstanding DIRECT balance', () => {
    const { data, sara } = scenario(0, { archived: true });
    data.transactions = [txn('t1', sara.id, 5000)];
    expect(archiveFriendBlocker(data, 'f-sara')).toMatch(/Settle up first/);
  });

  it('blocks deleting a friend whose group is only ARCHIVED, not deleted', () => {
    // Archiving is allowed here, deleting is not — the group still holds their history.
    const { data } = scenario(0, { archived: true });
    expect(archiveFriendBlocker(data, 'f-sara')).toBeNull();
    expect(canDeleteFriend(data, 'f-sara')).toBe(false);
    expect(deleteFriendBlocker(data, 'f-sara')).toMatch(/Delete Trip first/);
  });

  it('allows deleting a friend once every linked group is deleted', () => {
    const { data } = scenario(0, { deleted: true });
    expect(canDeleteFriend(data, 'f-sara')).toBe(true);
  });

  it('never blocks a delete on an unsettled balance alone', () => {
    // Delete is the escape hatch: no linked groups, so an open balance is fine.
    const sara = friend('f-sara', 'Sara');
    const data: AppData = {
      friends: [sara], transactions: [txn('t1', sara.id, 9900)],
      groups: [], members: [], expenses: [],
    };
    expect(canDeleteFriend(data, 'f-sara')).toBe(true);
  });

  it('ignores groups the friend is not linked to', () => {
    const { data } = scenario(300); // unsettled but Sara-linked
    const other = { ...group('g2', 'Other'), archived: false };
    data.groups.push(other);
    data.members.push(member('m-you-2', 'g2', 'You'));
    expect(deleteFriendBlocker(data, 'f-sara')).not.toMatch(/Other/);
  });
});
