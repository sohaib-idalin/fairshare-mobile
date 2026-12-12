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

const DARK: Base = {
  bg: hsl(228, 20, 6),
  surface: hsl(228, 17, 9.5),
  elevated: hsl(228, 16, 13),
  border: hsl(228, 12, 19),
  input: hsl(228, 15, 12.5),
  fg: hsl(228, 25, 96),
  muted: hsl(228, 14, 15),
  mutedFg: hsl(228, 10, 66),
  debt: hsl(358, 80, 68),
  debtSoft: hsl(358, 42, 17),
  credit: hsl(155, 60, 52),
  creditSoft: hsl(155, 42, 14),
  warn: hsl(38, 92, 62),
  warnSoft: hsl(38, 50, 16),
  shadow: hsl(228, 60, 2),
  scrim: hsl(228, 40, 3, 0.6),
};

const LIGHT: Base = {
  bg: hsl(220, 22, 96.5),
  surface: hsl(0, 0, 100),
  elevated: hsl(0, 0, 100),
  border: hsl(222, 16, 88),
  input: hsl(222, 22, 95),
  fg: hsl(228, 30, 11),
  muted: hsl(222, 20, 93.5),
  mutedFg: hsl(226, 11, 42),
  debt: hsl(356, 72, 47),
  debtSoft: hsl(356, 84, 96),
  credit: hsl(157, 70, 29),
  creditSoft: hsl(155, 52, 93),
  warn: hsl(30, 88, 38),
  warnSoft: hsl(40, 92, 93),
  shadow: hsl(228, 40, 30),
  scrim: hsl(228, 30, 8, 0.45),
};

const ACCENT: Record<AccentPref, { dark: Accent; light: Accent }> = {
  indigo: {
    dark: { primary: hsl(245, 86, 70), primaryFg: hsl(245, 60, 10), primarySoft: hsl(245, 40, 19), ring: hsl(245, 90, 72) },
    light: { primary: hsl(245, 70, 55), primaryFg: hsl(0, 0, 100), primarySoft: hsl(245, 80, 95), ring: hsl(245, 78, 58) },
  },
  ocean: {
    dark: { primary: hsl(205, 90, 64), primaryFg: hsl(210, 70, 9), primarySoft: hsl(207, 45, 17), ring: hsl(205, 90, 66) },
    light: { primary: hsl(208, 86, 42), primaryFg: hsl(0, 0, 100), primarySoft: hsl(205, 85, 94), ring: hsl(208, 86, 46) },
  },
  violet: {
    dark: { primary: hsl(272, 78, 72), primaryFg: hsl(272, 60, 11), primarySoft: hsl(272, 34, 19), ring: hsl(272, 82, 74) },
    light: { primary: hsl(272, 62, 52), primaryFg: hsl(0, 0, 100), primarySoft: hsl(272, 80, 96), ring: hsl(272, 62, 56) },
  },
  magenta: {
    dark: { primary: hsl(322, 78, 70), primaryFg: hsl(322, 60, 11), primarySoft: hsl(322, 34, 18), ring: hsl(322, 80, 72) },
    light: { primary: hsl(322, 70, 45), primaryFg: hsl(0, 0, 100), primarySoft: hsl(322, 80, 96), ring: hsl(322, 70, 50) },
  },
  graphite: {
    dark: { primary: hsl(228, 18, 88), primaryFg: hsl(228, 25, 9), primarySoft: hsl(228, 12, 20), ring: hsl(228, 30, 80) },
    light: { primary: hsl(228, 26, 18), primaryFg: hsl(0, 0, 100), primarySoft: hsl(228, 16, 92), ring: hsl(228, 30, 35) },
  },
};

export function palette(scheme: 'light' | 'dark', accent: AccentPref): Palette {
  return { ...(scheme === 'dark' ? DARK : LIGHT), ...ACCENT[accent][scheme] };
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
