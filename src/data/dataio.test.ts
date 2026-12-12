import { describe, it, expect } from 'vitest';
import { parseBundle } from './dataio';

const rec = (id: string) => ({ id });
const valid = {
  app: 'fairshare',
  schemaVersion: 2,
  exportedAt: '2026-07-25T00:00:00.000Z',
  friends: [{ id: 'f1', name: 'Sara' }],
  friendTransactions: [{ id: 't1', friendId: 'f1', type: 'give', amountMinor: 1200, currency: 'MAD' }],
  groups: [{ id: 'g1', name: 'Trip', currency: 'MAD' }],
  groupMembers: [{ id: 'm1', groupId: 'g1' }],
  expenses: [{ id: 'e1', groupId: 'g1', amountMinor: 500, currency: 'MAD', payers: [{ memberId: 'm1', amountMinor: 500 }], splits: [{ memberId: 'm1', shareMinor: 500 }] }],
};

describe('parseBundle', () => {
  it('accepts a well-formed bundle', () => {
    expect(parseBundle(JSON.stringify(valid)).friends).toHaveLength(1);
  });

  it('accepts a v1 bundle with no categories or templates', () => {
    expect(() => parseBundle(JSON.stringify(valid))).not.toThrow();
  });

  it('accepts the optional sections when present and well-formed', () => {
    const withExtras = { ...valid, customCategories: [rec('c1')], expenseTemplates: [] };
    expect(() => parseBundle(JSON.stringify(withExtras))).not.toThrow();
  });

  it('rejects invalid JSON with a readable message', () => {
    expect(() => parseBundle('{not json')).toThrow(/not valid JSON/i);
  });

  it('rejects a non-object top level', () => {
    expect(() => parseBundle('[]')).toThrow(/not a FairShare backup/i);
    expect(() => parseBundle('"hello"')).toThrow(/not a FairShare backup/i);
    expect(() => parseBundle('null')).toThrow(/not a FairShare backup/i);
  });

  it('rejects a file from another app', () => {
    expect(() => parseBundle(JSON.stringify({ ...valid, app: 'other' }))).toThrow(/not a FairShare backup/i);
  });

  // The original bug: only `friends` was checked, so a bundle missing `expenses`
  // got past parsing and threw a raw TypeError while building the preview.
  it.each(['friends', 'friendTransactions', 'groups', 'groupMembers', 'expenses'])(
    'rejects a bundle missing "%s"',
    (table) => {
      const broken: Record<string, unknown> = { ...valid };
      delete broken[table];
      expect(() => parseBundle(JSON.stringify(broken))).toThrow(new RegExp(table));
    },
  );

  it('rejects a collection that is not an array', () => {
    expect(() => parseBundle(JSON.stringify({ ...valid, expenses: {} }))).toThrow(/expenses/);
  });

  it('rejects a malformed optional section', () => {
    expect(() => parseBundle(JSON.stringify({ ...valid, expenseTemplates: 'nope' }))).toThrow(/expenseTemplates/);
  });

  it('rejects records without a string id, which would corrupt the store', () => {
    expect(() => parseBundle(JSON.stringify({ ...valid, friends: [{ name: 'no id' }] }))).toThrow(/friends/);
    expect(() => parseBundle(JSON.stringify({ ...valid, groups: [{ id: 42 }] }))).toThrow(/groups/);
    expect(() => parseBundle(JSON.stringify({ ...valid, expenses: [null] }))).toThrow(/expenses/);
  });

  it('rejects records whose money or links are broken', () => {
    const txn = valid.friendTransactions[0]!;
    const exp = valid.expenses[0]!;
    expect(() => parseBundle(JSON.stringify({ ...valid, friendTransactions: [{ ...txn, amountMinor: '1200' }] }))).toThrow(/friendTransactions/);
    expect(() => parseBundle(JSON.stringify({ ...valid, friendTransactions: [{ ...txn, amountMinor: 12.5 }] }))).toThrow(/friendTransactions/);
    expect(() => parseBundle(JSON.stringify({ ...valid, friendTransactions: [{ ...txn, type: 'gift' }] }))).toThrow(/friendTransactions/);
    expect(() => parseBundle(JSON.stringify({ ...valid, groups: [{ id: 'g1', name: 'Trip' }] }))).toThrow(/groups/);
    expect(() => parseBundle(JSON.stringify({ ...valid, expenses: [{ ...exp, splits: undefined }] }))).toThrow(/expenses/);
    expect(() => parseBundle(JSON.stringify({ ...valid, expenses: [{ ...exp, payers: [{ memberId: 'm1' }] }] }))).toThrow(/expenses/);
  });
});
