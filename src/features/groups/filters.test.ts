import { describe, it, expect } from 'vitest';
import { applyExpenseFilters, EMPTY_FILTERS, panelFilterCount, anyFilter } from './filters';
import type { Expense } from '@/domain/types';

const ex = (id: string, over: Partial<Expense>): Expense =>
  ({
    id,
    groupId: 'g',
    type: 'expense',
    occurredOn: '2026-12-10',
    currency: 'EUR',
    amountMinor: 1000,
    splitMethod: 'equal',
    payers: [{ memberId: 'a', amountMinor: 1000 }],
    splits: [{ memberId: 'a', shareMinor: 500 }, { memberId: 'b', shareMinor: 500 }],
    ...over,
  }) as unknown as Expense;

const list = [
  ex('1', { title: 'Taxi', category: 'transport', occurredOn: '2026-12-01' }),
  ex('2', { title: 'Dinner', category: 'food', occurredOn: '2026-12-10', payers: [{ memberId: 'c', amountMinor: 1000 }] as Expense['payers'], splits: [{ memberId: 'c', shareMinor: 1000 }] as Expense['splits'] }),
  ex('3', { title: 'Hammam', note: 'spa day', occurredOn: '2026-11-20' }),
];
const names: Record<string, string> = { a: 'Sara', b: 'Omar', c: 'Nadia' };
const nameOf = (id: string) => names[id];
const run = (f: Partial<typeof EMPTY_FILTERS>, receipts = new Set<string>()) =>
  applyExpenseFilters(list, { ...EMPTY_FILTERS, ...f }, receipts, nameOf).map((e) => e.id);

describe('expense filters', () => {
  it('keeps everything with no filters', () => expect(run({})).toEqual(['1', '2', '3']));
  it('matches a member who paid or has a share', () => {
    expect(run({ memberId: 'b' })).toEqual(['1', '3']);
    expect(run({ memberId: 'c' })).toEqual(['2']);
  });
  it('filters by category', () => expect(run({ category: 'food' })).toEqual(['2']));
  it('filters by date range, both ends included', () => {
    expect(run({ from: '2026-12-01' })).toEqual(['1', '2']);
    expect(run({ from: '2026-11-20', to: '2026-12-01' })).toEqual(['1', '3']);
  });
  it('keeps only expenses with a receipt', () => expect(run({ withReceipt: true }, new Set(['3']))).toEqual(['3']));
  it('searches title, note and names', () => {
    expect(run({ query: 'spa' })).toEqual(['3']);
    expect(run({ query: 'nadia' })).toEqual(['2']);
  });
  it('counts panel filters, not the search', () => {
    expect(panelFilterCount({ ...EMPTY_FILTERS, query: 'x', from: '2026-12-01', to: '2026-12-31', withReceipt: true })).toBe(2);
    expect(anyFilter({ ...EMPTY_FILTERS, query: 'x' })).toBe(true);
    expect(anyFilter(EMPTY_FILTERS)).toBe(false);
  });
});
