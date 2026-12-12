import type { AccentPref } from '@/state/settings';

/** Same design tokens as the web app (src/index.css), turned into colours. */

function hsl(h: number, s: number, l: number, a = 1): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  const hex = `#${to(f(0))}${to(f(8))}${to(f(4))}`;
  return a < 1 ? hex + to(a) : hex;
}

export interface Palette {
  bg: string;
  surface: string;
  elevated: string;
  border: string;
  input: string;
  fg: string;
  muted: string;
  mutedFg: string;
  debt: string;
  debtSoft: string;
  credit: string;
  creditSoft: string;
  warn: string;
  warnSoft: string;
  shadow: string;
  scrim: string;
  primary: string;
  primaryFg: string;
  primarySoft: string;
  ring: string;
}

type Base = Omit<Palette, 'primary' | 'primaryFg' | 'primarySoft' | 'ring'>;
type Accent = Pick<Palette, 'primary' | 'primaryFg' | 'primarySoft' | 'ring'>;
/** [hue, saturation %, lightness %, alpha?] — the web app's token format. */
type HSL = [number, number, number] | [number, number, number, number];
type Raw<T> = { [K in keyof T]: HSL };

function toHex(raw: Record<string, HSL>): Record<string, string> {
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, hsl(v[0], v[1], v[2], v[3] ?? 1)]));
}

const DARK: Raw<Base> = {
  bg: [228, 20, 6],
  surface: [228, 17, 9.5],
  elevated: [228, 16, 13],
  border: [228, 12, 19],
  input: [228, 15, 12.5],
  fg: [228, 25, 96],
  muted: [228, 14, 15],
  mutedFg: [228, 10, 66],
  debt: [358, 80, 68],
  debtSoft: [358, 42, 17],
  credit: [155, 60, 52],
  creditSoft: [155, 42, 14],
  warn: [38, 92, 62],
  warnSoft: [38, 50, 16],
  shadow: [228, 60, 2],
  scrim: [228, 40, 3, 0.6],
};

const LIGHT: Raw<Base> = {
  bg: [220, 22, 96.5],
  surface: [0, 0, 100],
  elevated: [0, 0, 100],
  border: [222, 16, 88],
  input: [222, 22, 95],
  fg: [228, 30, 11],
  muted: [222, 20, 93.5],
  mutedFg: [226, 11, 42],
  debt: [356, 72, 47],
  debtSoft: [356, 84, 96],
  credit: [157, 70, 29],
  creditSoft: [155, 52, 93],
  warn: [30, 88, 38],
  warnSoft: [40, 92, 93],
  shadow: [228, 40, 30],
  scrim: [228, 30, 8, 0.45],
};

const ACCENT: Record<AccentPref, { dark: Raw<Accent>; light: Raw<Accent> }> = {
  indigo: {
    dark: { primary: [245, 86, 70], primaryFg: [245, 60, 10], primarySoft: [245, 40, 19], ring: [245, 90, 72] },
    light: { primary: [245, 70, 55], primaryFg: [0, 0, 100], primarySoft: [245, 80, 95], ring: [245, 78, 58] },
  },
  ocean: {
    dark: { primary: [205, 90, 64], primaryFg: [210, 70, 9], primarySoft: [207, 45, 17], ring: [205, 90, 66] },
    light: { primary: [208, 86, 42], primaryFg: [0, 0, 100], primarySoft: [205, 85, 94], ring: [208, 86, 46] },
  },
  violet: {
    dark: { primary: [272, 78, 72], primaryFg: [272, 60, 11], primarySoft: [272, 34, 19], ring: [272, 82, 74] },
    light: { primary: [272, 62, 52], primaryFg: [0, 0, 100], primarySoft: [272, 80, 96], ring: [272, 62, 56] },
  },
  magenta: {
    dark: { primary: [322, 78, 70], primaryFg: [322, 60, 11], primarySoft: [322, 34, 18], ring: [322, 80, 72] },
    light: { primary: [322, 70, 45], primaryFg: [0, 0, 100], primarySoft: [322, 80, 96], ring: [322, 70, 50] },
  },
  graphite: {
    dark: { primary: [228, 18, 88], primaryFg: [228, 25, 9], primarySoft: [228, 12, 20], ring: [228, 30, 80] },
    light: { primary: [228, 26, 18], primaryFg: [0, 0, 100], primarySoft: [228, 16, 92], ring: [228, 30, 35] },
  },
};

export function palette(scheme: 'light' | 'dark', accent: AccentPref): Palette {
  return toHex({ ...(scheme === 'dark' ? DARK : LIGHT), ...ACCENT[accent][scheme] }) as unknown as Palette;
}

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

/**
 * The same tokens as CSS variables ("228 20% 6%"), for NativeWind classes such
 * as bg-surface or text-muted-fg (see tailwind.config.js). Alpha is dropped:
 * classes add their own with the / modifier.
 */
export function cssVars(scheme: 'light' | 'dark', accent: AccentPref): Record<string, string> {
  const raw: Record<string, HSL> = { ...(scheme === 'dark' ? DARK : LIGHT), ...ACCENT[accent][scheme] };
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [`--${kebab(k)}`, `${v[0]} ${v[1]}% ${v[2]}%`]));
}

export const ACCENT_SWATCH: Record<AccentPref, string> = {
  indigo: hsl(245, 70, 58),
  ocean: hsl(206, 86, 48),
  violet: hsl(272, 62, 56),
  magenta: hsl(322, 70, 50),
  graphite: hsl(228, 20, 30),
};

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
} as const;

/** Type scale (size / line height). */
export const type = {
  display: { fontSize: 40, lineHeight: 46, fontFamily: font.extrabold, letterSpacing: -1 },
  title: { fontSize: 26, lineHeight: 32, fontFamily: font.bold, letterSpacing: -0.5 },
  heading: { fontSize: 18, lineHeight: 24, fontFamily: font.semibold },
  body: { fontSize: 15, lineHeight: 21, fontFamily: font.regular },
  bodyStrong: { fontSize: 15, lineHeight: 21, fontFamily: font.semibold },
  label: { fontSize: 13, lineHeight: 18, fontFamily: font.medium },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: font.regular },
} as const;
