import { convert, money, clampToSafeMinor, type Money } from './money';
import type { CurrencyMap } from './balance';

/**
 * Bundled snapshot of approximate exchange rates, expressed as USD value of one
 * unit of each currency. Offline-only and intentionally approximate — the app
 * always shows the ORIGINAL per-currency amounts as the truth; converted totals
 * are labelled "≈". Users can override any rate in Settings.
 *
 * Snapshot captured 2026-07 (indicative). Not for financial use.
 */
export const USD_PER_UNIT: Record<string, number> = {
  USD: 1, EUR: 1.08, GBP: 1.27, CHF: 1.12, CAD: 0.73, AUD: 0.66, JPY: 0.0064,
  CNY: 0.138, INR: 0.012, MAD: 0.10, AED: 0.272, SAR: 0.267, EGP: 0.021,
  TRY: 0.030, SEK: 0.095, NOK: 0.093, DKK: 0.145, BRL: 0.18, MXN: 0.055,
  ZAR: 0.054, NGN: 0.00065, KES: 0.0078, THB: 0.028, SGD: 0.74, HKD: 0.128,
  KRW: 0.00073, PLN: 0.25, RUB: 0.011, BHD: 2.65, KWD: 3.25, TND: 0.32,
};

/**
 * True for a typed rate the converter can use: a plain positive decimal such as
 * "10.8", "0.093" or "11.". Half-typed or mistyped text ("", ".", "1.2.3",
 * "0x10", "0") is ignored so the bundled rate is used instead of crashing.
 */
export function isValidRate(text: string): boolean {
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return false;
  const n = Number(text);
  return Number.isFinite(n) && n > 0;
}

/**
 * The rate to convert 1 unit of `from` into `to`, as a decimal string.
 * Prefers a user override (value of 1 `from`-unit in the DEFAULT currency) when
 * `to` is the default currency; otherwise uses the bundled USD-pivot snapshot.
 * Returns null when we have no rate for either side.
 */
export function rateString(
  from: string,
  to: string,
  defaultCurrency: string,
  overrides: Record<string, string> = {},
): string | null {
  if (from === to) return '1';
  const fromOverride = overrides[from];
  if (to === defaultCurrency && fromOverride !== undefined && isValidRate(fromOverride)) return fromOverride;
  const toOverride = overrides[to];
  if (from === defaultCurrency && toOverride !== undefined && isValidRate(toOverride)) {
    return String(1 / Number(toOverride));
  }
  const uFrom = USD_PER_UNIT[from];
  const uTo = USD_PER_UNIT[to];
  if (!uFrom || !uTo) return null;
  return String(uFrom / uTo);
}

/** Convert a Money to the target currency; null if no rate available. */
export function convertMoney(
  m: Money,
  to: string,
  defaultCurrency: string,
  overrides: Record<string, string> = {},
): Money | null {
  const rate = rateString(m.currency, to, defaultCurrency, overrides);
  if (rate === null) return null;
  return convert(m, to, rate);
}

/**
 * Approximate total exposure of a currency map, expressed in `to`.
 *
 * Σ|minor| taken straight across currencies is meaningless — minor units are not
 * comparable between currencies, so ¥100,000 (≈$640) sorted above $700 purely
 * because 100000 > 70000. Converting first makes the ORDER right. Still
 * approximate, so this is for sorting and thresholds only, never for display.
 * Currencies with no known rate fall back to their raw magnitude.
 */
export function magnitudeIn(
  map: CurrencyMap,
  to: string,
  overrides: Record<string, string> = {},
): number {
  let total = 0;
  for (const [cur, rawMinor] of Object.entries(map)) {
    if (rawMinor === 0) continue;
    const abs = Math.abs(clampToSafeMinor(rawMinor));
    if (cur === to) {
      total += abs;
      continue;
    }
    const converted = convertMoney(money(abs, cur), to, to, overrides);
    total += converted ? Math.abs(converted.minor) : abs;
  }
  return total;
}

/**
 * Convert a per-currency map into a single approximate total in `to`.
 * Returns { total, exact } where exact=false if any currency lacked a rate
 * (those are dropped from the total).
 */
export function convertMapTo(
  map: CurrencyMap,
  to: string,
  overrides: Record<string, string> = {},
): { total: number; exact: boolean } {
  let total = 0;
  let exact = true;
  for (const [cur, rawMinor] of Object.entries(map)) {
    if (rawMinor === 0) continue;
    // Clamp defensively: this is an approximate display total, and the source
    // value (or a prior conversion) may be out of safe-integer range.
    const minor = clampToSafeMinor(rawMinor);
    if (cur === to) {
      total += minor;
      continue;
    }
    const converted = convertMoney(money(minor, cur), to, to, overrides);
    if (converted === null) {
      exact = false;
      continue;
    }
    if (converted.exact === false) {
      exact = false;
    }
    total += converted.minor;
  }
  return { total, exact };
}
