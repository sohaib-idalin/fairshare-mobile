// eslint-disable-next-line import/no-named-as-default -- big.js has one export, named Big
import Big from 'big.js';

/**
 * Largest-remainder apportionment. Distribute `total` minor units across the
 * given non-negative integer weights so that:
 *   - every recipient gets floor(total * w_i / Σw),
 *   - the leftover units go one-by-one to the largest fractional remainders,
 *   - ties are broken by index order (stable, deterministic),
 *   - Σ result === total, ALWAYS.
 *
 * This is the single primitive behind equal / percentage / shares splits.
 */
export function largestRemainder(total: number, weights: number[]): number[] {
  if (!Number.isInteger(total)) throw new Error('total must be an integer (minor units)');
  const n = weights.length;
  if (n === 0) return [];
  for (const w of weights) if (w < 0) throw new Error('weights must be non-negative');

  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW === 0) {
    // No weights → give everything to the first recipient (deterministic).
    const out = new Array<number>(n).fill(0);
    out[0] = total;
    return out;
  }

  const sign = total < 0 ? -1 : 1;
  const absTotal = Math.abs(total);

  const base: number[] = new Array<number>(n).fill(0);
  const remainders: { idx: number; rem: Big }[] = [];
  let distributed = 0;
  for (let i = 0; i < n; i++) {
    const exact = new Big(absTotal).times(weights[i]!).div(sumW);
    const floor = Number(exact.round(0, 0).toFixed(0)); // round down
    base[i] = floor;
    distributed += floor;
    remainders.push({ idx: i, rem: exact.minus(floor) });
  }
  const leftover = absTotal - distributed;
  // Assign leftover units to the largest remainders; ties → lower index first.
  remainders.sort((a, b) => {
    const c = b.rem.cmp(a.rem);
    return c !== 0 ? c : a.idx - b.idx;
  });
  for (let k = 0; k < leftover; k++) {
    const idx = remainders[k]!.idx;
    base[idx] = (base[idx] ?? 0) + 1;
  }
  return sign === -1 ? base.map((x) => -x) : base;
}

export type SplitMethod = 'equal' | 'exact' | 'percent' | 'shares' | 'adjustment';

export interface SplitInput {
  method: SplitMethod;
  total: number; // minor units
  /** Participant ids in a STABLE order (rounding remainder follows this order). */
  participantIds: string[];
  /** For 'exact': minor units per participant. Must be provided. */
  exact?: Record<string, number>;
  /** For 'percent': basis points per participant (Σ must be 10000). */
  basisPoints?: Record<string, number>;
  /** For 'shares': integer weight per participant (default 1). */
  shares?: Record<string, number>;
  /** For 'adjustment': fixed minor-unit ± per participant applied before an equal split of the remainder. */
  adjustments?: Record<string, number>;
}

export interface SplitResult {
  shares: Record<string, number>; // minor units per participant, Σ === total
}

/** Compute per-participant shares for any split method. Σ shares === total. */
export function computeSplit(input: SplitInput): SplitResult {
  const { method, total, participantIds } = input;
  if (participantIds.length === 0) return { shares: {} };
  const ids = participantIds;

  switch (method) {
    case 'equal': {
      const parts = largestRemainder(total, ids.map(() => 1));
      return { shares: zip(ids, parts) };
    }
    case 'shares': {
      const weights = ids.map((id) => {
        const w = input.shares?.[id] ?? 1;
        if (!Number.isInteger(w) || w < 0) throw new Error('shares must be non-negative integers');
        return w;
      });
      if (total !== 0 && weights.every((w) => w === 0)) {
        throw new Error('Give at least one person a share');
      }
      const parts = largestRemainder(total, weights);
      return { shares: zip(ids, parts) };
    }
    case 'percent': {
      const bps = ids.map((id) => input.basisPoints?.[id] ?? 0);
      const sum = bps.reduce((a, b) => a + b, 0);
      if (sum !== 10000) {
        throw new Error(`Percentages must sum to 100% (got ${(sum / 100).toFixed(2)}%)`);
      }
      const parts = largestRemainder(total, bps);
      return { shares: zip(ids, parts) };
    }
    case 'exact': {
      const shares: Record<string, number> = {};
      let sum = 0;
      for (const id of ids) {
        const v = input.exact?.[id] ?? 0;
        if (!Number.isInteger(v)) throw new Error('exact amounts must be integer minor units');
        if ((total >= 0 && v < 0) || (total < 0 && v > 0)) {
          throw new Error('Each person’s amount must be zero or more');
        }
        shares[id] = v;
        sum += v;
      }
      if (sum !== total) {
        throw new Error(`Exact amounts must sum to the total (assigned ${sum} of ${total})`);
      }
      return { shares };
    }
    case 'adjustment': {
      // Apply fixed ± adjustments, then split the remainder equally.
      const adj = ids.map((id) => input.adjustments?.[id] ?? 0);
      const adjSum = adj.reduce((a, b) => a + b, 0);
      const remainder = total - adjSum;
      const equalParts = largestRemainder(remainder, ids.map(() => 1));
      const shares: Record<string, number> = {};
      ids.forEach((id, i) => {
        shares[id] = adj[i]! + equalParts[i]!;
      });
      if (ids.some((id) => (total >= 0 ? shares[id]! < 0 : shares[id]! > 0))) {
        throw new Error('An adjustment leaves someone owing less than zero');
      }
      return { shares };
    }
    default:
      throw new Error(`Unknown split method: ${method as string}`);
  }
}

function zip(ids: string[], values: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  ids.forEach((id, i) => (out[id] = values[i]!));
  return out;
}

/**
 * Pairwise attribution for a single expense, via a member-net-consistent greedy
 * decomposition.
 *
 * Each member's net for the expense is `paid − share` (Σ = 0, all exact
 * integers). We greedily match the largest debtor with the largest creditor —
 * the SAME algorithm the group uses to simplify debts — so the resulting
 * pairwise matrix reconstructs member nets EXACTLY, even with multiple payers.
 *
 * Why not "proportional-to-payers": distributing each participant's share across
 * payers rounds the odd cent independently per participant, which does NOT
 * reconstruct the payers' nets exactly. That left a ±1-minor-unit residual on
 * the friend view after a group settle-up (the settle used member nets, the
 * friend view used proportional attribution, and the cent landed on different
 * pairs). Using one algorithm for both makes a settle-up zero both views.
 *
 * Deterministic tie-break by id ascending. Returns debtorId → creditorId → minor.
 */
export function attributePairwise(
  payers: { id: string; amount: number }[],
  splits: { id: string; share: number }[],
): Map<string, Map<string, number>> {
  const net = new Map<string, number>();
  for (const p of payers) net.set(p.id, (net.get(p.id) ?? 0) + p.amount);
  for (const s of splits) net.set(s.id, (net.get(s.id) ?? 0) - s.share);

  const debtors = [...net].filter(([, v]) => v < 0).map(([id, v]) => ({ id, amount: -v }));
  const creditors = [...net].filter(([, v]) => v > 0).map(([id, v]) => ({ id, amount: v }));
  const byMag = (a: { id: string; amount: number }, b: { id: string; amount: number }) =>
    b.amount - a.amount || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  debtors.sort(byMag);
  creditors.sort(byMag);

  const result = new Map<string, Map<string, number>>();
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di]!;
    const c = creditors[ci]!;
    const amt = Math.min(d.amount, c.amount);
    if (amt > 0) {
      let row = result.get(d.id);
      if (!row) {
        row = new Map();
        result.set(d.id, row);
      }
      row.set(c.id, (row.get(c.id) ?? 0) + amt);
      d.amount -= amt;
      c.amount -= amt;
    }
    if (d.amount === 0) di++;
    if (c.amount === 0) ci++;
  }
  return result;
}
