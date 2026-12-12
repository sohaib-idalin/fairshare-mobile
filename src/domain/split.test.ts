import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { largestRemainder, computeSplit, attributePairwise } from './split';

describe('largestRemainder (Money_Specification examples A–D)', () => {
  it('A: 100.00 MAD (10000) equally among 3 → [3334, 3333, 3333]', () => {
    expect(largestRemainder(10000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
  });
  it('B: ¥1000 among 3 → [334, 333, 333]', () => {
    expect(largestRemainder(1000, [1, 1, 1])).toEqual([334, 333, 333]);
  });
  it('C: 10.00 by basis points [3333,3333,3334] → [333, 333, 334]', () => {
    expect(largestRemainder(1000, [3333, 3333, 3334])).toEqual([333, 333, 334]);
  });
  it('D: shares 2:1:1 on 50.01 (5001) → [2501, 1250, 1250]', () => {
    expect(largestRemainder(5001, [2, 1, 1])).toEqual([2501, 1250, 1250]);
  });
});

describe('largestRemainder invariants (property-based)', () => {
  it('always sums exactly to total and every piece is non-negative', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.array(fc.integer({ min: 0, max: 50 }), { minLength: 1, maxLength: 12 }),
        (total, weights) => {
          const parts = largestRemainder(total, weights);
          const sum = parts.reduce((a, b) => a + b, 0);
          expect(sum).toBe(total);
          for (const p of parts) expect(p).toBeGreaterThanOrEqual(0);
        },
      ),
    );
  });

  it('is deterministic', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.array(fc.integer({ min: 1, max: 20 }), { minLength: 1, maxLength: 8 }),
        (total, weights) => {
          expect(largestRemainder(total, weights)).toEqual(largestRemainder(total, weights));
        },
      ),
    );
  });
});

describe('computeSplit', () => {
  const ids = ['a', 'b', 'c'];

  it('equal split sums to total', () => {
    const { shares } = computeSplit({ method: 'equal', total: 10000, participantIds: ids });
    expect(shares.a! + shares.b! + shares.c!).toBe(10000);
    expect(shares.a).toBe(3334);
  });

  it('exact split validates the sum', () => {
    expect(() =>
      computeSplit({ method: 'exact', total: 10000, participantIds: ids, exact: { a: 5000, b: 5000, c: 1 } }),
    ).toThrow();
    const ok = computeSplit({ method: 'exact', total: 10000, participantIds: ids, exact: { a: 5000, b: 3000, c: 2000 } });
    expect(ok.shares.c).toBe(2000);
  });

  it('percent split requires 10000 bp', () => {
    expect(() =>
      computeSplit({ method: 'percent', total: 1000, participantIds: ids, basisPoints: { a: 5000, b: 5000, c: 1 } }),
    ).toThrow();
    const ok = computeSplit({
      method: 'percent',
      total: 1000,
      participantIds: ids,
      basisPoints: { a: 3333, b: 3333, c: 3334 },
    });
    expect([ok.shares.a, ok.shares.b, ok.shares.c]).toEqual([333, 333, 334]);
  });

  it('shares/weights split', () => {
    const { shares } = computeSplit({ method: 'shares', total: 5001, participantIds: ids, shares: { a: 2, b: 1, c: 1 } });
    expect([shares.a, shares.b, shares.c]).toEqual([2501, 1250, 1250]);
  });

  it('adjustment split: fixed ± then equal remainder, sums to total', () => {
    const { shares } = computeSplit({
      method: 'adjustment',
      total: 9000,
      participantIds: ids,
      adjustments: { a: 300, b: 0, c: -300 },
    });
    expect(shares.a! + shares.b! + shares.c!).toBe(9000);
    // remainder 9000 split equally = 3000 each; then ±adj
    expect(shares.a).toBe(3300);
    expect(shares.c).toBe(2700);
  });
});

describe('attributePairwise reconciles to member nets', () => {
  it('You pay 100 dinner split equally with Sara → Sara owes You 50', () => {
    const m = attributePairwise([{ id: 'you', amount: 10000 }], [
      { id: 'you', share: 5000 },
      { id: 'sara', share: 5000 },
    ]);
    expect(m.get('sara')?.get('you')).toBe(5000);
    expect(m.get('you')).toBeUndefined(); // never owe yourself
  });

  it('property: pairwise reconstructs each member net EXACTLY, even with multiple payers', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 6 }),
        fc.integer({ min: 100, max: 1_000_000 }),
        fc.array(fc.integer({ min: 1, max: 5 }), { minLength: 2, maxLength: 6 }),
        (n, total, payerWeights) => {
          const ids = Array.from({ length: n }, (_, i) => `m${i}`);
          const shares = largestRemainder(total, ids.map(() => 1)); // equal split
          // multiple payers: split the total across the first few members by weight
          const numPayers = Math.min(n, payerWeights.length);
          const payerAmounts = largestRemainder(total, payerWeights.slice(0, numPayers));
          const payers = ids.slice(0, numPayers).map((id, i) => ({ id, amount: payerAmounts[i]! }));
          const splits = ids.map((id, i) => ({ id, share: shares[i]! }));
          const matrix = attributePairwise(payers, splits);

          const net: Record<string, number> = {};
          for (const id of ids) net[id] = 0;
          for (const [debtor, row] of matrix) {
            for (const [creditor, amt] of row) {
              net[debtor]! -= amt;
              net[creditor]! += amt;
            }
          }
          // expected net = paid − share, must match EXACTLY (this is the fix)
          for (let i = 0; i < n; i++) {
            const paid = i < numPayers ? payerAmounts[i]! : 0;
            expect(net[ids[i]!]).toBe(paid - shares[i]!);
          }
        },
      ),
    );
  });
});

describe('splits refuse shapes that would charge the wrong person', () => {
  const ids3 = ['a', 'b', 'c'];
  it('shares: every weight at 0 is refused instead of charging the first person', () => {
    expect(() => computeSplit({ method: 'shares', total: 3000, participantIds: ids3, shares: { a: 0, b: 0, c: 0 } })).toThrow(/at least one/);
  });
  it('shares: a 0 weight next to others is still fine', () => {
    const { shares } = computeSplit({ method: 'shares', total: 3000, participantIds: ids3, shares: { a: 0, b: 1, c: 1 } });
    expect([shares.a, shares.b, shares.c]).toEqual([0, 1500, 1500]);
  });
  it('exact: a negative amount is refused even when the total adds up', () => {
    expect(() => computeSplit({ method: 'exact', total: 10000, participantIds: ids3, exact: { a: -1000, b: 6000, c: 5000 } })).toThrow(/zero or more/);
  });
  it('exact: zero for someone is fine', () => {
    const { shares } = computeSplit({ method: 'exact', total: 10000, participantIds: ids3, exact: { a: 0, b: 6000, c: 4000 } });
    expect(shares.a).toBe(0);
  });
  it('adjustment: an adjustment that pushes someone below zero is refused', () => {
    expect(() => computeSplit({ method: 'adjustment', total: 9000, participantIds: ids3, adjustments: { a: -5000, b: 0, c: 0 } })).toThrow(/less than zero/);
  });
});
