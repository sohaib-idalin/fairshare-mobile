import { describe, it, expect } from 'vitest';
import {
  parseAmount, toDecimalString, convert, money, formatMoney, add, subtract,
  formatMinor, isAmountInRange, clampToSafeMinor, MAX_MINOR, roundToWhole, hasCurrencyMark,
} from './money';

describe('money parsing & formatting', () => {
  it('parses 2-decimal currencies to minor units', () => {
    expect(parseAmount('100', 'MAD')).toBe(10000);
    expect(parseAmount('100.00', 'MAD')).toBe(10000);
    expect(parseAmount('1,234.56', 'USD')).toBe(123456);
    expect(parseAmount('0.01', 'USD')).toBe(1);
  });

  it('parses 0- and 3-decimal currencies correctly', () => {
    expect(parseAmount('1000', 'JPY')).toBe(1000); // exponent 0
    expect(parseAmount('1.234', 'KWD')).toBe(1234); // exponent 3
    expect(parseAmount('1.5', 'BHD')).toBe(1500);
  });

  it('rounds half-even when parsing beyond the exponent', () => {
    expect(parseAmount('1.005', 'USD')).toBe(100); // 100.5 → 100 (even)
    expect(parseAmount('1.015', 'USD')).toBe(102); // 101.5 → 102 (even)
  });

  it('round-trips minor → decimal string', () => {
    expect(toDecimalString(10000, 'MAD')).toBe('100.00');
    expect(toDecimalString(1234, 'KWD')).toBe('1.234');
    expect(toDecimalString(1000, 'JPY')).toBe('1000');
  });

  it('formats via Intl with the correct fraction digits', () => {
    expect(formatMoney(money(10000, 'USD'), 'en-US')).toBe('$100.00');
    expect(formatMoney(money(1000, 'JPY'), 'en-US')).toBe('¥1,000');
  });

  it('rejects malformed input', () => {
    expect(() => parseAmount('12.3.4', 'USD')).toThrow();
    expect(() => parseAmount('abc', 'USD')).toThrow();
  });
});

describe('money arithmetic', () => {
  it('adds and subtracts within a currency', () => {
    expect(add(money(150, 'USD'), money(250, 'USD')).minor).toBe(400);
    expect(subtract(money(400, 'USD'), money(150, 'USD')).minor).toBe(250);
  });
  it('refuses cross-currency arithmetic', () => {
    expect(() => add(money(1, 'USD'), money(1, 'EUR'))).toThrow();
  });
});

describe('out-of-range amounts never crash the app', () => {
  it('accepts normal amounts and rejects absurd / non-integer ones', () => {
    expect(isAmountInRange(0)).toBe(true);
    expect(isAmountInRange(123456)).toBe(true);
    expect(isAmountInRange(MAX_MINOR)).toBe(true);
    expect(isAmountInRange(MAX_MINOR + 1)).toBe(false);
    expect(isAmountInRange(Number.MAX_SAFE_INTEGER)).toBe(false);
    expect(isAmountInRange(1.5)).toBe(false);
    expect(isAmountInRange(Infinity)).toBe(false);
    expect(isAmountInRange(NaN)).toBe(false);
  });

  it('clampToSafeMinor keeps values within safe-integer range', () => {
    expect(clampToSafeMinor(123456)).toBe(123456);
    expect(clampToSafeMinor(1e300)).toBe(Number.MAX_SAFE_INTEGER);
    expect(clampToSafeMinor(-1e300)).toBe(-Number.MAX_SAFE_INTEGER);
    expect(clampToSafeMinor(Infinity)).toBe(0); // non-finite → 0 (safe fallback)
    expect(clampToSafeMinor(NaN)).toBe(0);
  });

  it('formatMinor never throws on huge or non-finite values (money() would)', () => {
    expect(() => money(1e20, 'USD')).toThrow(); // the strict arithmetic invariant
    expect(() => formatMinor(1e20, 'USD')).not.toThrow();
    expect(formatMinor(NaN, 'USD')).toBe('—');
    expect(formatMinor(10000, 'USD', 'en-US')).toBe('$100.00'); // still correct for normal values
  });

  it('convert clamps rather than throwing when a product overflows', () => {
    // A huge (previously stored) MAD amount converted at a large rate must not throw.
    expect(() => convert(money(MAX_MINOR, 'MAD'), 'USD', '1000000')).not.toThrow();
    const out = convert(money(MAX_MINOR, 'MAD'), 'USD', '1000000');
    expect(Number.isSafeInteger(out.minor)).toBe(true);
  });
});

describe('currency conversion (Money_Specification example E)', () => {
  it('250.00 MAD at 0.100345 → 2509 minor USD ($25.09), half-even', () => {
    const out = convert(money(25000, 'MAD'), 'USD', '0.100345');
    // 25000 minor MAD = 250.00 MAD → 250 * 0.100345 = 25.086250 USD → 2508.625 minor → 2509
    expect(out.minor).toBe(2509);
    expect(out.currency).toBe('USD');
  });

  it('handles exponent differences (USD→JPY)', () => {
    // $10.00 at 150 JPY/USD → ¥1500
    const out = convert(money(1000, 'USD'), 'JPY', '150');
    expect(out.minor).toBe(1500);
  });
});

describe('round balances', () => {
  it('rounds to whole units and formats without decimals', () => {
    expect(roundToWhole(1260, 'EUR')).toBe(1300);
    expect(roundToWhole(-1249, 'EUR')).toBe(-1200);
    expect(roundToWhole(500, 'JPY')).toBe(500);
    expect(formatMinor(1260, 'EUR', 'en-US', { whole: true })).toBe('€13');
    expect(formatMinor(1260, 'EUR', 'en-US')).toBe('€12.60');
  });
});

describe('currency mark fallback (Android)', () => {
  it('spots a missing mark', () => {
    expect(hasCurrencyMark('650.00')).toBe(false);
    expect(hasCurrencyMark('−1,250.00')).toBe(false);
    expect(hasCurrencyMark('$650.00')).toBe(true);
    expect(hasCurrencyMark('MAD 650.00')).toBe(true);
  });
  it('adds the mark the way a browser shows it', () => {
    const realIntl = globalThis.Intl;
    const real = realIntl.NumberFormat;
    // Pretend to be Hermes: format without any currency mark.
    (globalThis as { Intl: typeof Intl }).Intl = {
      ...realIntl,
      NumberFormat: function (loc: string, o: Intl.NumberFormatOptions) {
        return new real(loc, { ...o, style: 'decimal' });
      } as unknown as typeof Intl.NumberFormat,
    };
    try {
      expect(formatMinor(65000, 'USD', 'en-US')).toBe('$650.00');
      expect(formatMinor(65000, 'MAD', 'en-US')).toBe('MAD 650.00');
      expect(formatMinor(-1250, 'EUR', 'en-US')).toBe('-€12.50');
      expect(formatMinor(65000, 'EUR', 'fr-FR')).toMatch(/^650,00\s€$/);
    } finally {
      (globalThis as { Intl: typeof Intl }).Intl = realIntl;
    }
  });
});
