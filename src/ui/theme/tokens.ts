/**
 * The FairShare web app's colour tokens (fairshare-app/src/index.css), as HSL
 * triples. ThemeProvider sets them as CSS variables at the root, and
 * tailwind.config.js reads them, so `bg-surface`, `text-debt` and the rest mean
 * the same thing here as on the web.
 */
export type Scheme = 'light' | 'dark';
export type Accent = 'indigo' | 'ocean' | 'violet' | 'magenta' | 'graphite';

type Palette = Record<string, string>;

const base: Record<Scheme, Palette> = {
  dark: {
    bg: '228 20% 6%',
    surface: '228 17% 9.5%',
    elevated: '228 16% 13%',
    border: '228 12% 19%',
    input: '228 15% 12.5%',
    fg: '228 25% 96%',
    muted: '228 14% 15%',
    'muted-fg': '228 10% 66%',
    debt: '358 80% 68%',
    'debt-fg': '358 60% 10%',
    'debt-soft': '358 42% 17%',
    credit: '155 60% 52%',
    'credit-soft': '155 42% 14%',
    warn: '38 92% 62%',
    'warn-soft': '38 50% 16%',
    shadow: '228 60% 2%',
    scrim: '228 40% 3%',
  },
  light: {
    bg: '220 22% 96.5%',
    surface: '0 0% 100%',
    elevated: '0 0% 100%',
    border: '222 16% 88%',
    input: '222 22% 95%',
    fg: '228 30% 11%',
    muted: '222 20% 93.5%',
    'muted-fg': '226 11% 42%',
    debt: '356 72% 47%',
    'debt-fg': '0 0% 100%',
    'debt-soft': '356 84% 96%',
    credit: '157 70% 29%',
    'credit-soft': '155 52% 93%',
    warn: '30 88% 38%',
    'warn-soft': '40 92% 93%',
    shadow: '228 40% 30%',
    scrim: '228 30% 8%',
  },
};

const accents: Record<Accent, Record<Scheme, Palette>> = {
  indigo: {
    // Dark primary sits at 74% lightness so purple text keeps 5:1 on its soft
    // fill and on muted chips (70% measured 4.2:1).
    dark: { primary: '245 86% 74%', 'primary-fg': '245 60% 10%', 'primary-soft': '245 40% 19%', ring: '245 90% 76%' },
    light: { primary: '245 70% 55%', 'primary-fg': '0 0% 100%', 'primary-soft': '245 80% 95%', ring: '245 78% 58%' },
  },
  ocean: {
    dark: { primary: '205 90% 64%', 'primary-fg': '210 70% 9%', 'primary-soft': '207 45% 17%', ring: '205 90% 66%' },
    light: { primary: '208 86% 42%', 'primary-fg': '0 0% 100%', 'primary-soft': '205 85% 94%', ring: '208 86% 46%' },
  },
  violet: {
    dark: { primary: '272 78% 72%', 'primary-fg': '272 60% 11%', 'primary-soft': '272 34% 19%', ring: '272 82% 74%' },
    light: { primary: '272 62% 52%', 'primary-fg': '0 0% 100%', 'primary-soft': '272 80% 96%', ring: '272 62% 56%' },
  },
  magenta: {
    dark: { primary: '322 78% 70%', 'primary-fg': '322 60% 11%', 'primary-soft': '322 34% 18%', ring: '322 80% 72%' },
    light: { primary: '322 70% 45%', 'primary-fg': '0 0% 100%', 'primary-soft': '322 80% 96%', ring: '322 70% 50%' },
  },
  graphite: {
    dark: { primary: '228 18% 88%', 'primary-fg': '228 25% 9%', 'primary-soft': '228 12% 20%', ring: '228 30% 80%' },
    light: { primary: '228 26% 18%', 'primary-fg': '0 0% 100%', 'primary-soft': '228 16% 92%', ring: '228 30% 35%' },
  },
};

/** Every token for a scheme and accent, keyed by name without the `--`. */
export function palette(scheme: Scheme, accent: Accent): Palette {
  return { ...base[scheme], ...accents[accent][scheme] };
}

/** A token as a colour string, for the few places that can't take a class (icons, status bar). */
export function color(p: Palette, name: string, alpha = 1): string {
  const v = p[name];
  if (!v) throw new Error(`Unknown colour token: ${name}`);
  const [h, s, l] = v.split(' ');
  return `hsla(${h}, ${s}, ${l}, ${alpha})`;
}
