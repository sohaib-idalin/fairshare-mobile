import { describe, expect, it } from 'vitest';
import { friendStatementHtml } from './statement';
import type { Friend, FriendTransaction } from '@/domain/types';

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
});
