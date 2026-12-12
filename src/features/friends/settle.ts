import { parseAmount, toDecimalString } from '@/domain/money';
import type { CurrencyMap } from '@/domain/balance';

/** Every open currency, included, at its full amount. */
export function settleSeed(directNet: CurrencyMap) {
  const entries = Object.entries(directNet).filter(([, v]) => v !== 0);
  return {
    amounts: Object.fromEntries(entries.map(([c, v]) => [c, toDecimalString(Math.abs(v), c)])) as Record<string, string>,
    included: Object.fromEntries(entries.map(([c]) => [c, true])) as Record<string, boolean>,
  };
}

/** What one currency row would record: minor units, or why it can't. */
export function settleRowState(input: string, currency: string, net: number): { minor: number; error?: string; over?: boolean } {
  let minor: number;
  try {
    minor = parseAmount(input, currency);
  } catch {
    return { minor: 0, error: 'Enter a number, like 12.50' };
  }
  if (minor <= 0) return { minor: 0, error: 'Enter an amount above zero' };
  return { minor, over: minor > Math.abs(net) };
}
