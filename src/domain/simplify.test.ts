import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { simplifyDebts, applyTransfers } from './simplify';

describe('debt simplification', () => {
  it('resolves a simple triangle', () => {
    // a owes 100, b owes 50, c is owed 150
    const transfers = simplifyDebts({ a: -10000, b: -5000, c: 15000 });
    expect(transfers).toEqual([
      { from: 'a', to: 'c', amount: 10000 },
      { from: 'b', to: 'c', amount: 5000 },
    ]);
  });

  it('is deterministic under tie-breaking by id', () => {
    const t1 = simplifyDebts({ a: -5000, b: -5000, c: 5000, d: 5000 });
    const t2 = simplifyDebts({ d: 5000, c: 5000, b: -5000, a: -5000 });
    expect(t1).toEqual(t2);
  });

  it('rejects non-zero-sum input', () => {
    expect(() => simplifyDebts({ a: -100, b: 50 })).toThrow();
  });

  it('property: applying the plan zeroes everyone and uses ≤ n−1 transfers', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -1_000_000, max: 1_000_000 }), { minLength: 2, maxLength: 10 }),
        (raw) => {
          // force net-zero by absorbing the remainder into the last member
          const nets: Record<string, number> = {};
          let sum = 0;
          raw.forEach((v, i) => {
            nets[`m${i}`] = v;
            sum += v;
          });
          nets[`m${raw.length - 1}`]! -= sum;

          const nonZeroMembers = Object.values(nets).filter((v) => v !== 0).length;
          const transfers = simplifyDebts(nets);
          expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZeroMembers - 1));

          const after = applyTransfers(nets, transfers);
          for (const v of Object.values(after)) expect(v).toBe(0);
          for (const t of transfers) expect(t.amount).toBeGreaterThan(0);
        },
      ),
    );
  });
});
