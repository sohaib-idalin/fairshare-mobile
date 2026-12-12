import { describe, expect, it } from 'vitest';
import type { Envelope, Expense, Friend, FriendTransaction, Group, GroupMember } from '@/domain/types';
import { buildGroupSnapshot, buildPairSnapshot, PUBLIC_HISTORY_LIMIT } from './publicSnapshot';

const env: Envelope = {
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: 1,
  serverUpdatedAt: 1,
  deletedAt: null,
  rev: 1,
  lastEditedBy: { deviceId: 'd', displayName: 'Ann' },
  tier: 'shared',
};

const friend: Friend = { ...env, id: 'f1', name: 'Bobby Tables', archived: false, pinned: false, peerName: 'Bob Tables', pairSlot: 'a', pairStatus: 'active' };
const txn = (id: string, patch: Partial<FriendTransaction>): FriendTransaction => ({
  ...env, id, friendId: 'f1', type: 'give', amountMinor: 1000, currency: 'EUR', occurredOn: '2026-12-01', ...patch,
});

describe('public pair snapshot', () => {
  const txns = [
    txn('t1', { note: 'secret pizza note' }),
    txn('t2', { type: 'receive', amountMinor: 300, occurredOn: '2026-12-02' }),
    txn('t3', { deletedAt: '2026-12-03T00:00:00Z', amountMinor: 99999 }),
  ];

  it('shows balances from both sides and who paid', () => {
    const s = buildPairSnapshot(friend, txns, 'Ann Lee', { maskNames: false, includeNotes: false });
    expect(s.title).toBe('Ann Lee & Bob Tables');
    expect(s.balances).toEqual([{ currency: 'EUR', rows: [{ name: 'Ann Lee', net: 700 }, { name: 'Bob Tables', net: -700 }] }]);
    expect(s.settle).toEqual([{ currency: 'EUR', from: 'Bob Tables', to: 'Ann Lee', amount: 700 }]);
    expect(s.history.map((h) => [h.date, h.paidBy])).toEqual([['2026-12-02', 'Bob Tables'], ['2026-12-01', 'Ann Lee']]);
  });

  it('keeps two people with the same name apart', () => {
    const s = buildPairSnapshot({ ...friend, peerName: 'Ann Lee' }, txns, 'Ann Lee', { maskNames: false, includeNotes: false });
    expect(s.balances[0]!.rows).toEqual([{ name: 'Ann Lee', net: 700 }, { name: 'Ann Lee (2)', net: -700 }]);
    expect(s.settle).toEqual([{ currency: 'EUR', from: 'Ann Lee (2)', to: 'Ann Lee', amount: 700 }]);
    const masked = buildPairSnapshot({ ...friend, peerName: 'Al Lo' }, txns, 'Ann Lee', { maskNames: true, includeNotes: false });
    expect(masked.balances[0]!.rows.map((r) => r.name)).toEqual(['AL', 'AL2']);
  });

  it('leaves notes, ids and deleted rows out unless asked', () => {
    const s = buildPairSnapshot(friend, txns, 'Ann Lee', { maskNames: false, includeNotes: false });
    const json = JSON.stringify(s);
    expect(json).not.toContain('secret');
    expect(json).not.toContain('99999');
    expect(json).not.toContain('"t1"');
    expect(json).not.toContain('f1');
    const withNotes = buildPairSnapshot(friend, txns, 'Ann Lee', { maskNames: false, includeNotes: true });
    expect(JSON.stringify(withNotes)).toContain('secret pizza note');
  });

  it('masks names to initials', () => {
    const s = buildPairSnapshot(friend, txns, 'Ann Lee', { maskNames: true, includeNotes: false });
    expect(s.title).toBe('AL & BT');
    expect(JSON.stringify(s)).not.toMatch(/Ann|Bob/);
  });
});

describe('public group snapshot', () => {
  const group: Group = { ...env, id: 'g1', name: 'Beach House', currency: 'EUR', archived: false, pinned: false, emoji: '🏖' };
  const member = (id: string, displayName: string): GroupMember => ({ ...env, id, groupId: 'g1', displayName, kind: 'friend', defaultWeight: 1, role: 'member', uid: null });
  const members = [member('m1', 'Sam Stone'), member('m2', 'Sara Smith'), member('m3', 'Lee')];
  const expense = (id: string, patch: Partial<Expense> = {}): Expense => ({
    ...env, id, groupId: 'g1', type: 'expense', occurredOn: '2026-12-01', currency: 'EUR', amountMinor: 900, splitMethod: 'equal',
    payers: [{ memberId: 'm1', amountMinor: 900 }],
    splits: [{ memberId: 'm1', shareMinor: 300 }, { memberId: 'm2', shareMinor: 300 }, { memberId: 'm3', shareMinor: 300 }],
    ...patch,
  });

  it('nets each person and suggests transfers that sum to zero', () => {
    const s = buildGroupSnapshot(group, members, [expense('e1', { title: 'Groceries' })], { maskNames: false, includeNotes: false });
    expect(s.balances[0]!.rows).toEqual([{ name: 'Sam Stone', net: 600 }, { name: 'Lee', net: -300 }, { name: 'Sara Smith', net: -300 }]);
    expect(s.settle.reduce((a, t) => a + t.amount, 0)).toBe(600);
    expect(s.history[0]).toMatchObject({ title: 'Groceries', paidBy: 'Sam Stone', amount: 900 });
  });

  it('keeps people apart when their initials match', () => {
    const s = buildGroupSnapshot(group, members, [expense('e1')], { maskNames: true, includeNotes: false });
    const names = s.balances[0]!.rows.map((r) => r.name).sort();
    expect(names).toEqual(['LE', 'SS', 'SS2']);
    expect(s.title).toBe('BH');
  });

  it('keeps the newest history and says when older items were left out', () => {
    const many = Array.from({ length: PUBLIC_HISTORY_LIMIT + 5 }, (_, i) =>
      expense(`e${i}`, { occurredOn: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}` }),
    );
    const s = buildGroupSnapshot(group, members, many, { maskNames: false, includeNotes: false });
    expect(s.history).toHaveLength(PUBLIC_HISTORY_LIMIT);
    expect(s.truncated).toBe(true);
    expect(s.history[0]!.date >= s.history[s.history.length - 1]!.date).toBe(true);
  });
});
