// eslint-disable-next-line import/no-named-as-default -- big.js has one export, named Big
import Big from 'big.js';
import { currencyExponent, getCurrency } from './currency';

/**
 * Money is ALWAYS an integer number of minor units + an ISO currency code.
 * Never a float. All arithmetic that isn't trivially integer goes through big.js
 * with an explicit rounding mode (half-even / banker's rounding).
 *
 * See <Money_Specification> in the master prompt — the examples there are encoded
 * as unit tests in money.test.ts / split.test.ts.
 */
export interface Money {
  minor: number;
  currency: string;
  exact: boolean; // true if this is a precise value, false if approximate (e.g. converted)
}

/**
 * Largest magnitude (in minor units) an amount may take when created or stored.
 * Set well below Number.MAX_SAFE_INTEGER (~9.0e15) so that summing balances and
 * converting across currencies stay within exact-integer range. Anything beyond
 * this is almost certainly a typo and is rejected at the input boundary.
 */
export const MAX_MINOR = 1e13; // 10,000,000,000,000

/** True when a minor value is a safe integer within the allowed magnitude. */
export function isAmountInRange(minor: number): boolean {
  return Number.isSafeInteger(minor) && Math.abs(minor) <= MAX_MINOR;
}

/**
 * Coerce any number to a safe integer minor value — used ONLY on the display /
 * approximate-conversion path so a huge or non-finite value (e.g. legacy data or
 * a cross-currency product) can never make money() throw and crash the render.
 */
export function clampToSafeMinor(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const MAX = Number.MAX_SAFE_INTEGER;
  return Math.max(-MAX, Math.min(MAX, Math.trunc(n)));
}

export function money(minor: number, currency: string, exact: boolean = true): Money {
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Money.minor must be a safe integer, got ${minor}`);
  }
  return { minor, currency, exact };
}

export function zero(currency: string): Money {
  return { minor: 0, currency, exact: true };
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.minor + b.minor, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.minor - b.minor, a.currency);
}

export function negate(a: Money): Money {
  return money(-a.minor, a.currency);
}

export function isZero(a: Money): boolean {
  return a.minor === 0;
}

export function compare(a: Money, b: Money): number {
  assertSameCurrency(a, b);
  return a.minor - b.minor;
}

// big.js rounding modes: 0=down,1=half-up,2=half-even,3=up
const HALF_EVEN = 2 as const;

/**
 * Parse a locale-agnostic / grouped decimal string into minor units for a
 * currency. Accepts "1,234.56", "1234.56", "1 234,56" is NOT supported here —
 * the calculator handles free-form input; this is the strict parser used for
 * committing a resolved value. Rounds half-even to the currency exponent.
 */
export function parseAmount(input: string, currency: string): number {
  const exp = currencyExponent(currency);
  const cleaned = normalizeNumber(input.replace(/\s/g, '').trim());
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return 0;
  if (!/^-?\d*\.?\d*$/.test(cleaned)) {
    throw new Error(`Not a valid amount: "${input}"`);
  }
  const big = new Big(cleaned);
  const scaled = big.times(new Big(10).pow(exp));
  return Number(scaled.round(0, HALF_EVEN).toFixed(0));
}

/**
 * Turns one typed number into a plain "1234.56" string. Phones set to French or
 * Arabic (Morocco) type a comma as the decimal mark, so a single comma with one
 * or two digits after it ("12,5", "12,50") is the decimal point. Otherwise
 * commas group thousands ("1,000", "1,234.56") and are dropped.
 */
export function normalizeNumber(token: string): string {
  if (!token.includes(',')) return token;
  if (!token.includes('.') && /^-?\d*,\d{1,2}$/.test(token)) return token.replace(',', '.');
  return token.replace(/,/g, '');
}

/** Convert minor units to a plain decimal string (no currency symbol, no grouping). */
export function toDecimalString(minor: number, currency: string): string {
  const exp = currencyExponent(currency);
  if (exp === 0) return String(minor);
  const big = new Big(minor).div(new Big(10).pow(exp));
  return big.toFixed(exp);
}

/**
 * Format a raw minor amount for display. Unlike money(), this NEVER throws — the
 * UI must render even a pathological stored value without crashing. Intl formats
 * any finite number (safe integer or not); non-finite values fall back to a dash.
 * Use this for all display; use money() + arithmetic for calculations.
 */
export function formatMinor(
  minor: number,
  currency: string,
  locale: string = navigatorLocale(),
  opts: { signDisplay?: 'auto' | 'always' | 'never' | 'exceptZero' } = {},
): string {
  const exp = currencyExponent(currency);
  const value = minor / Math.pow(10, exp);
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: exp,
      maximumFractionDigits: exp,
      signDisplay: opts.signDisplay ?? 'auto',
    }).format(value);
  } catch {
    // Unknown ISO code → fall back to a symbol-less format.
    const meta = getCurrency(currency);
    return `${value.toFixed(exp)} ${meta.code}`;
  }
}

/** Format Money for display via Intl.NumberFormat with the correct currency. */
export function formatMoney(
  m: Money,
  locale: string = navigatorLocale(),
  opts: { signDisplay?: 'auto' | 'always' | 'never' | 'exceptZero' } = {},
): string {
  return formatMinor(m.minor, m.currency, locale, opts);
}

/** Absolute-value formatting (color/label convey the sign in the UI). */
export function formatAbs(m: Money, locale?: string): string {
  return formatMoney(money(Math.abs(m.minor), m.currency), locale, { signDisplay: 'never' });
}

/** Round a big.js decimal (in minor units) to an integer, half-even. */
export function roundMinorHalfEven(value: Big): number {
  return Number(value.round(0, HALF_EVEN).toFixed(0));
}

/**
 * Convert a Money amount to another currency using a decimal-string rate.
 * The rate is quote-per-base for the currency's *major* units; we adjust for the
 * exponent difference and round half-even. The original is always the source of
 * truth; converted values are display/cache only.
 */
export function convert(m: Money, toCurrency: string, rate: string): Money {
  const fromExp = currencyExponent(m.currency);
  const toExp = currencyExponent(toCurrency);
  // minor_from → major_from → major_to → minor_to
  const majorFrom = new Big(m.minor).div(new Big(10).pow(fromExp));
  const majorTo = majorFrom.times(new Big(rate));
  const minorTo = majorTo.times(new Big(10).pow(toExp));
  // Converted amounts are approximate ("≈") and display-only; clamp so an
  // extreme product can never overflow the safe-integer range and throw.
  return money(clampToSafeMinor(roundMinorHalfEven(minorTo)), toCurrency, m.currency === toCurrency);
}

/**
 * Optional app-wide locale override for number/currency formatting. When null
 * (the default) formatting follows the device locale (`navigator.language`) so
 * each device renders in its own convention. Settings can pin a specific locale
 * so every device agrees. Set from the UI via {@link setLocaleOverride}.
 */
let localeOverride: string | null = null;

export function setLocaleOverride(locale: string | null): void {
  localeOverride = locale;
}

/** The effective locale for money formatting (override, else device). */
export function resolveLocale(): string {
  return navigatorLocale();
}

function navigatorLocale(): string {
  if (localeOverride) return localeOverride;
  try {
    return globalThis.navigator?.language || 'en-US';
  } catch {
    return 'en-US';
  }
}
