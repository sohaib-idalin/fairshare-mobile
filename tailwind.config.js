/**
 * NativeWind theme: the same tokens and type scale as the FairShare web app
 * (fairshare-app/tailwind.config.js), so its classes carry over as they are.
 * The colour variables are set at the root from src/ui/theme/tokens.ts, which
 * follows the theme and accent settings.
 * @type {import('tailwindcss').Config}
 */
const plugin = require('tailwindcss/plugin');

const v = (name) => `hsl(var(--${name}) / <alpha-value>)`;

// Android picks a font by its family name, not by weight, so each weight
// class names its own font file.
const WEIGHTS = {
  normal: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
  extrabold: 'InstrumentSans_700Bold',
};
// Bricolage Grotesque sets the titles and every amount; Instrument Sans the rest.
const DISPLAY = {
  medium: 'BricolageGrotesque_500Medium',
  semibold: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
  extrabold: 'BricolageGrotesque_800ExtraBold',
};

module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        elevated: v('elevated'),
        border: v('border'),
        input: v('input'),
        ring: v('ring'),
        fg: v('fg'),
        muted: v('muted'),
        'muted-fg': v('muted-fg'),
        primary: { DEFAULT: v('primary'), fg: v('primary-fg'), soft: v('primary-soft') },
        debt: { DEFAULT: v('debt'), soft: v('debt-soft') },
        credit: { DEFAULT: v('credit'), soft: v('credit-soft') },
        warn: { DEFAULT: v('warn'), soft: v('warn-soft') },
        scrim: v('scrim'),
        shadow: v('shadow'),
        ink: { DEFAULT: v('ink'), fg: v('ink-fg'), muted: v('ink-muted'), credit: v('ink-credit'), debt: v('ink-debt') },
      },
      // Material 3 roles, tuned for Inter (weights come from the Text component).
      // A modular scale (about 1.25) from a 15 px body.
      fontSize: {
        display: ['46px', { lineHeight: '50px', letterSpacing: '-1.4px' }],
        headline: ['30px', { lineHeight: '36px', letterSpacing: '-0.6px' }],
        'title-lg': ['23px', { lineHeight: '28px', letterSpacing: '-0.35px' }],
        title: ['17px', { lineHeight: '23px', letterSpacing: '-0.1px' }],
        body: ['15px', { lineHeight: '22px' }],
        label: ['13px', { lineHeight: '18px', letterSpacing: '0.05px' }],
        caption: ['12px', { lineHeight: '16px', letterSpacing: '0.1px' }],
        // Tailwind's defaults with line heights that suit Inter on a phone.
        xs: ['12px', { lineHeight: '16px' }],
        sm: ['14px', { lineHeight: '20px' }],
        base: ['16px', { lineHeight: '24px' }],
        lg: ['18px', { lineHeight: '26px' }],
        xl: ['20px', { lineHeight: '28px' }],
        '2xl': ['24px', { lineHeight: '30px' }],
        '3xl': ['30px', { lineHeight: '36px' }],
        '4xl': ['36px', { lineHeight: '42px' }],
      },
      // Radius follows rank: the ledger slab 28, sheets 20, controls 14, small marks 10.
      borderRadius: { sm: '10px', md: '14px', lg: '20px', xl: '28px' },
      fontFamily: {
        sans: ['InstrumentSans_400Regular'],
      },
    },
  },
  corePlugins: { fontWeight: false },
  plugins: [
    plugin(({ addUtilities }) => {
      addUtilities(Object.fromEntries(Object.entries(WEIGHTS).map(([k, f]) => [`.font-${k}`, { fontFamily: f }])));
      addUtilities(Object.fromEntries(Object.entries(DISPLAY).map(([k, f]) => [`.font-display-${k}`, { fontFamily: f }])));
    }),
  ],
};
