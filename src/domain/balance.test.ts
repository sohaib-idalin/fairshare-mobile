import { describe, it, expect } from 'vitest';
import type { Expense, FriendTransaction } from './types';
import { directFriendNet, groupMemberNets, friendGroupNet, friendGroupSettleNet, groupSettlePlan, groupPairwise } from './balance';
import { simplifyDebts } from './simplify';

function envelope() {
  return {
    createdAt: new Date().toISOString(),
    updatedAt: Date.now(),
    serverUpdatedAt: null,
    deletedAt: null,
    rev: 1,
    lastEditedBy: { deviceId: 'test', displayName: 'You' },
    tier: 'local' as const,
  };
}

function txn(p: Partial<FriendTransaction> & Pick<FriendTransaction, 'type' | 'amountMinor'>): FriendTransaction {
  return {
    id: crypto.randomUUID(),
    friendId: 'f1',
    currency: 'MAD',
    occurredOn: '2026-07-18',
    ...envelope(),
    ...p,
  };
}

function expense(p: Partial<Expense> & Pick<Expense, 'amountMinor' | 'payers' | 'splits'>): Expense {
  return {
    id: crypto.randomUUID(),
    groupId: 'g1',
    type: 'expense',
    occurredOn: '2026-07-18',
    currency: 'MAD',
    splitMethod: 'equal',
    ...envelope(),
    ...p,
  };
}

describe('direct friend balances', () => {
  it('give increases, receive decreases, settlement cancels', () => {
    const net = directFriendNet([
      txn({ type: 'give', amountMinor: 10000 }), // +100
      txn({ type: 'receive', amountMinor: 3000 }), // -30
      txn({ type: 'settlement', settlementPayer: 'friend', amountMinor: 7000 }), // -70
    ]);
    expect(net.MAD).toBe(0); // all square
  });

  it('keeps currencies separate', () => {
    const net = directFriendNet([
      txn({ type: 'give', amountMinor: 10000, currency: 'MAD' }),
      txn({ type: 'give', amountMinor: 5000, currency: 'USD' }),
    ]);
    expect(net.MAD).toBe(10000);
    expect(net.USD).toBe(5000);
  });

  it('ignores tombstoned transactions', () => {
    const net = directFriendNet([{ ...txn({ type: 'give', amountMinor: 10000 }), deletedAt: new Date().toISOString() }]);
    expect(net.MAD ?? 0).toBe(0);
  });
});

describe('group member nets', () => {
  it('sums to zero across all members (per currency)', () => {
    const nets = groupMemberNets([
      expense({
        amountMinor: 9000,
        payers: [{ memberId: 'you', amountMinor: 9000 }],
        splits: [
          { memberId: 'you', shareMinor: 3000 },
          { memberId: 'a', shareMinor: 3000 },
          { memberId: 'b', shareMinor: 3000 },
        ],
      }),
    ]);
    const total = Object.values(nets).reduce((s, m) => s + (m.MAD ?? 0), 0);
    expect(total).toBe(0);
    expect(nets.you!.MAD).toBe(6000); // paid 9000, share 3000
    expect(nets.a!.MAD).toBe(-3000);
  });

  it('income flips the direction of contribution', () => {
    // You receive a 100 refund benefiting You and Sara equally
    const nets = groupMemberNets([
      expense({
        type: 'income',
        amountMinor: 10000,
        payers: [{ memberId: 'you', amountMinor: 10000 }],
        splits: [
          { memberId: 'you', shareMinor: 5000 },
          { memberId: 'sara', shareMinor: 5000 },
        ],
      }),
    ]);
    expect(nets.you!.MAD).toBe(-5000); // holds group's cash → owes it
    expect(nets.sara!.MAD).toBe(5000); // is owed her half of the refund
  });
});

describe('Friend ↔ Group balance model', () => {
  it('surfaces the pairwise You↔friend amount and a settlement cancels it', () => {
    const dinner = expense({
      amountMinor: 10000,
      payers: [{ memberId: 'you', amountMinor: 10000 }],
      splits: [
        { memberId: 'you', shareMinor: 5000 },
        { memberId: 'saraM', shareMinor: 5000 },
      ],
    });
    const before = friendGroupNet([dinner], 'you', 'saraM');
    expect(before.MAD).toBe(5000); // Sara owes You 50

    // Sara settles by paying You 50 → transfer from Sara to You
    const settle = expense({
      type: 'transfer',
      amountMinor: 5000,
      payers: [{ memberId: 'saraM', amountMinor: 5000 }],
      splits: [{ memberId: 'you', shareMinor: 5000 }],
    });
    const after = friendGroupNet([dinner, settle], 'you', 'saraM');
    expect(after.MAD).toBe(0); // settled
  });
});

describe('multi-payer settle-up zeroes the friend view (regression: ±0.01 bug)', () => {
  it('two friends pay 50 each for a 3-way split; settling in the group zeroes every friend pair', () => {
    // You, A, B. A and B each pay 50 (total 100), split equally 3 ways.
    const mainExpense = expense({
      amountMinor: 10000,
      payers: [
        { memberId: 'A', amountMinor: 5000 },
        { memberId: 'B', amountMinor: 5000 },
      ],
      splits: [
        { memberId: 'You', shareMinor: 3334 },
        { memberId: 'A', shareMinor: 3333 },
        { memberId: 'B', shareMinor: 3333 },
      ],
    });

    // Group settle-up: simplify member nets and record the transfers.
    const nets = groupMemberNets([mainExpense]);
    const perCurrency: Record<string, number> = {};
    for (const [id, m] of Object.entries(nets)) perCurrency[id] = m.MAD ?? 0;
    const transfers = simplifyDebts(perCurrency);
    const settlements = transfers.map((t) =>
      expense({
        type: 'transfer',
        amountMinor: t.amount,
        payers: [{ memberId: t.from, amountMinor: t.amount }],
        splits: [{ memberId: t.to, shareMinor: t.amount }],
      }),
    );

    const ledger = [mainExpense, ...settlements];
    // Every friend pair with You must be exactly zero after settling.
    expect(friendGroupNet(ledger, 'You', 'A').MAD ?? 0).toBe(0);
    expect(friendGroupNet(ledger, 'You', 'B').MAD ?? 0).toBe(0);
    // And the group itself is settled.
    const after = groupMemberNets(ledger);
    for (const m of Object.values(after)) expect(m.MAD ?? 0).toBe(0);
  });
});

describe('Option A: net-to-settle clears the friend view on a simplified settle', () => {
  // Reproduces the demo: You pays Riad 900 (split 3), Sara pays Dinner 240 (split 3).
  // Raw You↔Sara is non-zero, but the simplified plan routes differently.
  const you = 'you', sara = 'sara', karim = 'karim';
  const riad = expense({
    amountMinor: 90000,
    payers: [{ memberId: you, amountMinor: 90000 }],
    splits: [
      { memberId: you, shareMinor: 30000 },
      { memberId: sara, shareMinor: 30000 },
      { memberId: karim, shareMinor: 30000 },
    ],
  });
  const dinner = expense({
    amountMinor: 24000,
    payers: [{ memberId: sara, amountMinor: 24000 }],
    splits: [
      { memberId: you, shareMinor: 8000 },
      { memberId: sara, shareMinor: 8000 },
      { memberId: karim, shareMinor: 8000 },
    ],
  });

  it('net-to-settle differs from raw before settling', () => {
    const raw = friendGroupNet([riad, dinner], you, sara).MAD ?? 0;
    const settle = friendGroupSettleNet([riad, dinner], you, sara).MAD ?? 0;
    // raw: Sara owes You 300 (Riad) − 80 (Dinner You owe Sara) = 220
    expect(raw).toBe(22000);
    // net-to-settle is Sara's true net with You (she's owed by Karim too)
    expect(settle).not.toBe(22000);
    expect(settle).toBeGreaterThan(0);
  });

  it('after recording the simplified plan, every friend pair settles to zero', () => {
    const nets = groupMemberNets([riad, dinner]);
    const perCur: Record<string, number> = {};
    for (const [id, m] of Object.entries(nets)) perCur[id] = m.MAD ?? 0;
    const settlements = simplifyDebts(perCur).map((t) =>
      expense({
        type: 'transfer',
        amountMinor: t.amount,
        payers: [{ memberId: t.from, amountMinor: t.amount }],
        splits: [{ memberId: t.to, shareMinor: t.amount }],
      }),
    );
    const ledger = [riad, dinner, ...settlements];
    expect(groupSettlePlan(ledger)).toHaveLength(0);
    expect(friendGroupSettleNet(ledger, you, sara).MAD ?? 0).toBe(0);
    expect(friendGroupSettleNet(ledger, you, karim).MAD ?? 0).toBe(0);
  });
});

describe('group who-owes-whom', () => {
  it('produces netted positive-amount pairwise entries', () => {
    const nets = groupPairwise([
      expense({
        amountMinor: 12000,
        payers: [{ memberId: 'you', amountMinor: 12000 }],
        splits: [
          { memberId: 'you', shareMinor: 4000 },
          { memberId: 'a', shareMinor: 4000 },
          { memberId: 'b', shareMinor: 4000 },
        ],
      }),
    ]);
    // a and b each owe you 40
    expect(nets).toContainEqual({ debtor: 'a', creditor: 'you', amount: 4000, currency: 'MAD' });
    expect(nets).toContainEqual({ debtor: 'b', creditor: 'you', amount: 4000, currency: 'MAD' });
  });
});
