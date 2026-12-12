import { describe, it, expect } from 'vitest';
import { convertMapTo, isValidRate, magnitudeIn, rateString } from './rates';

describe('rateString', () => {
  it('is 1 for the same currency', () => {
    expect(rateString('USD', 'USD', 'USD')).toBe('1');
  });

  it('prefers a user override when converting INTO the default currency', () => {
    expect(rateString('EUR', 'MAD', 'MAD', { EUR: '11' })).toBe('11');
  });

  it('inverts a user override when converting OUT of the default currency', () => {
    expect(Number(rateString('MAD', 'EUR', 'MAD', { EUR: '10' }))).toBeCloseTo(0.1, 12);
  });

  it('falls back to the USD-pivot snapshot', () => {
    // 1 EUR ≈ 1.08 USD, 1 MAD ≈ 0.10 USD → 1 EUR ≈ 10.8 MAD
    expect(Number(rateString('EUR', 'MAD', 'USD'))).toBeCloseTo(10.8, 6);
  });

  it('returns null when either side has no known rate', () => {
    expect(rateString('EUR', 'XYZ', 'USD')).toBeNull();
    expect(rateString('XYZ', 'EUR', 'USD')).toBeNull();
  });
});

describe('magnitudeIn', () => {
  it('orders by converted value, not by raw minor units', () => {
    // ¥100,000 (JPY exponent 0 → 100000 minor, ≈ $640) must rank BELOW
    // $700 (70000 minor). Comparing raw minor units gets this backwards.
    const yen = magnitudeIn({ JPY: 100_000 }, 'USD');
    const usd = magnitudeIn({ USD: 70_000 }, 'USD');
    expect(yen).toBeLessThan(usd);
  });

  it('is sign-insensitive — it measures exposure, not direction', () => {
    expect(magnitudeIn({ USD: -5000 }, 'USD')).toBe(magnitudeIn({ USD: 5000 }, 'USD'));
  });

  it('adds exposure across currencies rather than letting it cancel', () => {
    // Owed 4000 in one currency and owing 4000 in another is real exposure,
    // even though the converted NET would be about zero.
    const both = magnitudeIn({ USD: 4000, EUR: -4000 }, 'USD');
    expect(both).toBeGreaterThan(magnitudeIn({ USD: 4000 }, 'USD'));
  });

  it('ignores zero entries', () => {
    expect(magnitudeIn({ USD: 0, EUR: 0 }, 'USD')).toBe(0);
    expect(magnitudeIn({}, 'USD')).toBe(0);
  });

  it('falls back to the raw magnitude for an unknown currency', () => {
    expect(magnitudeIn({ XYZ: 1234 }, 'USD')).toBe(1234);
  });
});

describe('convertMapTo', () => {
  it('passes same-currency amounts through untouched and stays exact', () => {
    expect(convertMapTo({ USD: 12345 }, 'USD')).toEqual({ total: 12345, exact: true });
  });

  it('marks the total approximate once a conversion is involved', () => {
    expect(convertMapTo({ EUR: 10000 }, 'USD').exact).toBe(false);
  });

  it('drops unknown currencies and reports the total as inexact', () => {
    const { total, exact } = convertMapTo({ USD: 5000, XYZ: 999 }, 'USD');
    expect(total).toBe(5000);
    expect(exact).toBe(false);
  });

  it('nets opposite signs across currencies', () => {
    // ≈ +$100 and ≈ −$108 → a small negative total, not their raw minor sum.
    const { total } = convertMapTo({ USD: 10_000, EUR: -10_000 }, 'USD');
    expect(total).toBeLessThan(0);
    expect(total).toBeGreaterThan(-2000);
  });
});

describe('typed rate overrides', () => {
  it('accepts plain positive decimals', () => {
    for (const ok of ['10', '10.8', '0.093', '11.', '.5']) expect(isValidRate(ok)).toBe(true);
    for (const bad of ['', '.', '0', '0.0', '1.2.3', '0x10', '-1', 'abc', '1e5']) expect(isValidRate(bad)).toBe(false);
  });

  it('ignores a half-typed override instead of crashing the converted total', () => {
    expect(rateString('EUR', 'MAD', 'MAD', { EUR: '.' })).toBe(String(1.08 / 0.1));
    expect(() => convertMapTo({ EUR: 1000, MAD: 500 }, 'MAD', { EUR: '1.2.3' })).not.toThrow();
    expect(rateString('EUR', 'MAD', 'MAD', { EUR: '11' })).toBe('11');
    expect(rateString('MAD', 'EUR', 'MAD', { EUR: '10' })).toBe('0.1');
  });
});
