/**
 * Currency registry. The exponent is the number of minor-unit decimal places
 * (MAD/USD/EUR = 2, JPY = 0, BHD/KWD/TND = 3). Money is stored ONLY as integer
 * minor units; the exponent tells us how to parse and format.
 */
export interface CurrencyMeta {
  code: string;
  name: string;
  exponent: number;
  symbol?: string;
}

const REGISTRY: Record<string, CurrencyMeta> = {
  MAD: { code: 'MAD', name: 'Moroccan Dirham', exponent: 2, symbol: 'DH' },
  USD: { code: 'USD', name: 'US Dollar', exponent: 2, symbol: '$' },
  EUR: { code: 'EUR', name: 'Euro', exponent: 2, symbol: '€' },
  GBP: { code: 'GBP', name: 'British Pound', exponent: 2, symbol: '£' },
  JPY: { code: 'JPY', name: 'Japanese Yen', exponent: 0, symbol: '¥' },
  CHF: { code: 'CHF', name: 'Swiss Franc', exponent: 2 },
  CAD: { code: 'CAD', name: 'Canadian Dollar', exponent: 2, symbol: '$' },
  AUD: { code: 'AUD', name: 'Australian Dollar', exponent: 2, symbol: '$' },
  CNY: { code: 'CNY', name: 'Chinese Yuan', exponent: 2, symbol: '¥' },
  INR: { code: 'INR', name: 'Indian Rupee', exponent: 2, symbol: '₹' },
  AED: { code: 'AED', name: 'UAE Dirham', exponent: 2 },
  SAR: { code: 'SAR', name: 'Saudi Riyal', exponent: 2 },
  EGP: { code: 'EGP', name: 'Egyptian Pound', exponent: 2 },
  TRY: { code: 'TRY', name: 'Turkish Lira', exponent: 2, symbol: '₺' },
  SEK: { code: 'SEK', name: 'Swedish Krona', exponent: 2 },
  NOK: { code: 'NOK', name: 'Norwegian Krone', exponent: 2 },
  DKK: { code: 'DKK', name: 'Danish Krone', exponent: 2 },
  BRL: { code: 'BRL', name: 'Brazilian Real', exponent: 2, symbol: 'R$' },
  MXN: { code: 'MXN', name: 'Mexican Peso', exponent: 2, symbol: '$' },
  ZAR: { code: 'ZAR', name: 'South African Rand', exponent: 2 },
  NGN: { code: 'NGN', name: 'Nigerian Naira', exponent: 2, symbol: '₦' },
  KES: { code: 'KES', name: 'Kenyan Shilling', exponent: 2 },
  THB: { code: 'THB', name: 'Thai Baht', exponent: 2, symbol: '฿' },
  SGD: { code: 'SGD', name: 'Singapore Dollar', exponent: 2, symbol: '$' },
  HKD: { code: 'HKD', name: 'Hong Kong Dollar', exponent: 2, symbol: '$' },
  KRW: { code: 'KRW', name: 'South Korean Won', exponent: 0, symbol: '₩' },
  PLN: { code: 'PLN', name: 'Polish Złoty', exponent: 2 },
  RUB: { code: 'RUB', name: 'Russian Ruble', exponent: 2, symbol: '₽' },
  BHD: { code: 'BHD', name: 'Bahraini Dinar', exponent: 3 },
  KWD: { code: 'KWD', name: 'Kuwaiti Dinar', exponent: 3 },
  TND: { code: 'TND', name: 'Tunisian Dinar', exponent: 3 },
};

const FALLBACK: CurrencyMeta = { code: 'MAD', name: 'Moroccan Dirham', exponent: 2, symbol: 'DH' };

export function getCurrency(code: string): CurrencyMeta {
  return REGISTRY[code.toUpperCase()] ?? { code: code.toUpperCase(), name: code.toUpperCase(), exponent: 2 };
}

export function currencyExponent(code: string): number {
  return getCurrency(code).exponent;
}

export function allCurrencies(): CurrencyMeta[] {
  return Object.values(REGISTRY).sort((a, b) => a.code.localeCompare(b.code));
}

export function isKnownCurrency(code: string): boolean {
  return code.toUpperCase() in REGISTRY;
}

/** Auto-detect a sensible default currency from the device locale; fallback MAD. */
export function detectDefaultCurrency(): string {
  try {
    const locale = Intl.NumberFormat().resolvedOptions().locale;
    // Map a handful of common locales → currency. This is best-effort only.
    const region = locale.split('-')[1]?.toUpperCase();
    const byRegion: Record<string, string> = {
      MA: 'MAD', US: 'USD', GB: 'GBP', FR: 'EUR', DE: 'EUR', ES: 'EUR', IT: 'EUR',
      JP: 'JPY', CN: 'CNY', IN: 'INR', AE: 'AED', SA: 'SAR', EG: 'EGP', CA: 'CAD',
      AU: 'AUD', BR: 'BRL', MX: 'MXN', ZA: 'ZAR', NG: 'NGN', KE: 'KES', TR: 'TRY',
      CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', TH: 'THB', SG: 'SGD', KR: 'KRW',
      PL: 'PLN', RU: 'RUB', BH: 'BHD', KW: 'KWD', TN: 'TND',
    };
    if (region && byRegion[region]) return byRegion[region];
  } catch {
    /* ignore */
  }
  return FALLBACK.code;
}
