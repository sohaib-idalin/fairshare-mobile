import { describe, expect, it } from 'vitest';
import { friendStatementHtml, groupStatementHtml } from './statement';
import type { Expense, Group, GroupMember , Friend, FriendTransaction } from '@/domain/types';

const friend = { id: 'f1', name: 'Sara <b>' } as Friend;
const t = (p: Partial<FriendTransaction>) => ({ id: Math.random().toString(), friendId: 'f1', currency: 'USD', occurredOn: '2026-12-01', deletedAt: null, ...p }) as FriendTransaction;

describe('friend statement', () => {
  it('shows the direct balance and escapes names', () => {
    const html = friendStatementHtml(friend, [t({ type: 'give', amountMinor: 5000 }), t({ type: 'receive', amountMinor: 1000 }), t({ type: 'give', amountMinor: 999, deletedAt: '2026-12-02' })]);
    expect(html).toContain('Sara &lt;b&gt;');
    expect(html).not.toContain('<b>');
    expect(html).toContain('+$40.00');
    expect(html).toContain('Direct transactions (2)');
  });
  it('says all settled when nothing is owed', () => {
    expect(friendStatementHtml(friend, [])).toContain('All settled');
  });
  it('adds group balances so the total matches the friend screen', () => {
    const html = friendStatementHtml(friend, [t({ type: 'give', amountMinor: 5000 })], [{ name: 'Trip', net: { USD: 2500 } }]);
    expect(html).toContain('+$75.00');
    expect(html).toContain('Shared in groups');
    expect(html).toContain('Direct: +$50.00');
  });
});

describe('group statement', () => {
  const g = { id: 'g1', name: 'Trip', currency: 'MAD' } as Group;
  const m = (id: string, displayName: string) => ({ id, groupId: 'g1', displayName }) as GroupMember;
  const e = (id: string, currency: string, amountMinor: number): Expense =>
    ({ id, groupId: 'g1', type: 'expense', occurredOn: '2026-12-01', currency, amountMinor, splitMethod: 'equal', payers: [{ memberId: 'a', amountMinor }], splits: [{ memberId: 'a', shareMinor: amountMinor / 2 }, { memberId: 'b', shareMinor: amountMinor / 2 }], deletedAt: null }) as unknown as Expense;
  it('gives a balance table for each currency used', () => {
    const html = groupStatementHtml(g, [m('a', 'Ali'), m('b', 'Bea')], [e('1', 'MAD', 10000), e('2', 'EUR', 4000)]);
    expect(html).toContain('Balances (MAD)');
    expect(html).toContain('Balances (EUR)');
    expect(html).toContain('@page');
  });
});

describe('statement preview', () => {
  it('lays the page out at the PDF page width', async () => {
    const { previewHtml } = await import('./statement');
    const html = '<head><meta name="viewport" content="width=device-width, initial-scale=1"><title>x</title></head>';
    const out = previewHtml(html);
    expect(out).toContain('<meta name="viewport" content="width=794">');
    expect(out).not.toContain('device-width');
  });
});
