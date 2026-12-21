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
  // Night: the ink deepens to the colour of a Marrakech evening sky.
  dark: {
    bg: '236 41.2% 6.7%',
    surface: '235 36.5% 12.4%',
    elevated: '236 33.3% 15.9%',
    border: '234 28.6% 22%',
    input: '235 34.2% 14.3%',
    fg: '235 46.2% 94.9%',
    muted: '235 30.2% 16.9%',
    'muted-fg': '235 19.8% 67.3%',
    debt: '9 100% 69.2%',
    'debt-soft': '8 57.3% 14.7%',
    credit: '158 65.1% 53.9%',
    'credit-soft': '159 52.5% 11.6%',
    warn: '40 87.6% 58.8%',
    'warn-soft': '40 62.5% 12.5%',
    shadow: '236 60% 2%',
    scrim: '236 45% 3%',
    // The ledger slab: the one block of strong colour on a page.
    ink: '236 45.1% 22.2%',
    'ink-fg': '233 47.4% 96.3%',
    'ink-muted': '236 35.9% 74.9%',
    'ink-credit': '156 71.6% 66.9%',
    'ink-debt': '11 100% 75.9%',
  },
  // Day: cool chalk paper and deep blue-black ink.
  light: {
    bg: '230 23.1% 94.9%',
    surface: '0 0% 100%',
    elevated: '0 0% 100%',
    border: '231 23.3% 88.2%',
    input: '228 29.4% 96.7%',
    fg: '237 50.6% 15.1%',
    muted: '229 26.8% 92%',
    'muted-fg': '232 15.1% 41.6%',
    debt: '8 72.4% 48.2%',
    'debt-soft': '13 79.3% 94.3%',
    credit: '161 88.2% 26.7%',
    'credit-soft': '153 45.8% 90.6%',
    warn: '35 100% 30.2%',
    'warn-soft': '39 81.4% 91.6%',
    shadow: '237 40% 25%',
    scrim: '237 40% 8%',
    ink: '237 50.6% 15.1%',
    'ink-fg': '233 47.4% 96.3%',
    'ink-muted': '236 35.9% 74.9%',
    'ink-credit': '156 71.6% 66.9%',
    'ink-debt': '11 100% 75.9%',
  },
};

const accents: Record<Accent, Record<Scheme, Palette>> = {
  // The default: Majorelle blue.
  indigo: {
    dark: { primary: '244 100% 76.1%', 'primary-fg': '245 60% 11.8%', 'primary-soft': '245 38.6% 22.4%', ring: '244 100% 78%' },
    light: { primary: '246 69% 54.5%', 'primary-fg': '0 0% 100%', 'primary-soft': '245 85.2% 94.7%', ring: '246 69% 58%' },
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
