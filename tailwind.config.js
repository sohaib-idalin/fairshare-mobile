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
// class names its own Inter file. The web app's font-* classes carry over.
const WEIGHTS = {
  normal: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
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
        debt: { DEFAULT: v('debt'), soft: v('debt-soft'), fg: v('debt-fg') },
        credit: { DEFAULT: v('credit'), soft: v('credit-soft') },
        warn: { DEFAULT: v('warn'), soft: v('warn-soft') },
        scrim: v('scrim'),
        shadow: v('shadow'),
      },
      // Material 3 roles, tuned for Inter (weights come from the Text component).
      fontSize: {
        display: ['40px', { lineHeight: '46px', letterSpacing: '-1.2px' }],
        headline: ['28px', { lineHeight: '34px', letterSpacing: '-0.7px' }],
        'title-lg': ['22px', { lineHeight: '28px', letterSpacing: '-0.44px' }],
        title: ['17px', { lineHeight: '24px', letterSpacing: '-0.17px' }],
        body: ['15px', { lineHeight: '22px' }],
        label: ['13px', { lineHeight: '18px' }],
        caption: ['12px', { lineHeight: '16px' }],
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
      borderRadius: { sm: '10px', md: '14px', lg: '20px', xl: '28px' },
      fontFamily: {
        sans: ['Inter_400Regular'],
      },
    },
  },
  corePlugins: { fontWeight: false },
  plugins: [
    plugin(({ addUtilities }) => {
      addUtilities(Object.fromEntries(Object.entries(WEIGHTS).map(([k, f]) => [`.font-${k}`, { fontFamily: f }])));
    }),
  ],
};
