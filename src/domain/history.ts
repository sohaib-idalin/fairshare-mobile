import { friendTxnSign } from "./balance";
import type { Expense, FriendTransaction } from "./types";

/**
 * Each member's running net (paid minus share) in one currency, after each
 * expense in date order, starting from 0. The last point is the member's
 * balance from those expenses. Income counts the other way round.
 */
export function memberNetHistory(
  expenses: Expense[],
  memberIds: string[],
  currency: string,
): Map<string, number[]> {
  const ordered = expenses
    .filter((e) => !e.deletedAt && e.currency === currency)
    .sort((a, b) => a.occurredOn.localeCompare(b.occurredOn) || a.createdAt.localeCompare(b.createdAt));
  const running = new Map<string, number>(memberIds.map((id) => [id, 0]));
  const series = new Map<string, number[]>(memberIds.map((id) => [id, [0]]));
  for (const e of ordered) {
    const sign = e.type === "income" ? -1 : 1;
    for (const p of e.payers) running.set(p.memberId, (running.get(p.memberId) ?? 0) + sign * p.amountMinor);
    for (const s of e.splits) running.set(s.memberId, (running.get(s.memberId) ?? 0) - sign * s.shareMinor);
    for (const id of memberIds) series.get(id)!.push(running.get(id) ?? 0);
  }
  return series;
}

/** Your running balance with a friend in one currency, after each payment in date order, starting from 0. */
export function friendNetHistory(txns: FriendTransaction[], currency: string): number[] {
  const ordered = txns
    .filter((t) => !t.deletedAt && t.currency === currency)
    .sort((a, b) => a.occurredOn.localeCompare(b.occurredOn) || a.createdAt.localeCompare(b.createdAt));
  const out = [0];
  let net = 0;
  for (const t of ordered) {
    net += friendTxnSign(t) * t.amountMinor;
    out.push(net);
  }
  return out;
}
