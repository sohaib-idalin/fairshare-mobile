/**
 * Debt simplification — greedy min-cash-flow.
 *
 * Input: net balance per member for a SINGLE currency, where a positive net
 * means "is owed" (creditor) and negative means "owes" (debtor). Construction
 * guarantees Σ nets === 0; we assert it.
 *
 * Algorithm: repeatedly match the largest debtor with the largest creditor and
 * transfer min(|debt|, credit). Deterministic tie-breaking by memberId ascending.
 * Produces ≤ n−1 transfers (optimal minimization is NP-hard; greedy is the
 * industry standard and always net-zero correct).
 */
export interface Transfer {
  from: string; // debtor pays
  to: string; // creditor receives
  amount: number; // minor units, > 0
}

export function simplifyDebts(nets: Record<string, number>): Transfer[] {
  const entries = Object.entries(nets).filter(([, v]) => v !== 0);
  const sum = entries.reduce((a, [, v]) => a + v, 0);
  if (sum !== 0) {
    throw new Error(`Net balances must sum to zero (got ${sum})`);
  }

  const debtors = entries
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, amount: -v })); // positive magnitude owed
  const creditors = entries
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, amount: v }));

  // Deterministic order: largest magnitude first, ties by id ascending.
  const byMagnitude = (a: { id: string; amount: number }, b: { id: string; amount: number }) =>
    b.amount - a.amount || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  debtors.sort(byMagnitude);
  creditors.sort(byMagnitude);

  const transfers: Transfer[] = [];
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di]!;
    const c = creditors[ci]!;
    const amount = Math.min(d.amount, c.amount);
    if (amount > 0) {
      transfers.push({ from: d.id, to: c.id, amount });
      d.amount -= amount;
      c.amount -= amount;
    }
    if (d.amount === 0) di++;
    if (c.amount === 0) ci++;
  }
  return transfers;
}

/** Apply a set of transfers to nets and return the resulting nets (for testing). */
export function applyTransfers(nets: Record<string, number>, transfers: Transfer[]): Record<string, number> {
  const out = { ...nets };
  for (const t of transfers) {
    out[t.from] = (out[t.from] ?? 0) + t.amount;
    out[t.to] = (out[t.to] ?? 0) - t.amount;
  }
  return out;
}
