import { useMemo, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { MD3DarkTheme, MD3LightTheme, PaperProvider, configureFonts, type MD3Theme } from 'react-native-paper';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  CircleDot,
  Menu,
  Minus,
  Search,
  Square,
  SquareCheck,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from './theme';

/*
 * The Paper variant: Material You (MD3) components from React Native Paper,
 * coloured with FairShare's own tokens so money red/green and the accent stay
 * the same as on the NativeWind version.
 */

// Paper asks for Material Community icon names inside its own parts
// (checkboxes, chips, search bars). They are drawn with Lucide instead.
const ICONS: Record<string, LucideIcon> = {
  check: Check,
  close: X,
  'close-circle': X,
  magnify: Search,
  menu: Menu,
  minus: Minus,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'arrow-left': ChevronLeft,
  'checkbox-marked': SquareCheck,
  'checkbox-blank-outline': Square,
  'radiobox-marked': CircleDot,
  'radiobox-blank': Circle,
  'menu-down': ChevronDown,
};

function PaperIcon({ name, color, size }: { name: string; color: string | undefined; size: number }) {
  const I = ICONS[name] ?? Circle;
  return <I size={size} color={color ?? 'currentColor'} />;
}

const fontFamily = (weight: string) =>
  ({ '400': 'Inter_400Regular', '500': 'Inter_500Medium', '600': 'Inter_600SemiBold', '700': 'Inter_700Bold' })[weight] ?? 'Inter_400Regular';

function fonts() {
  const base = MD3LightTheme.fonts;
  const config = Object.fromEntries(
    Object.entries(base).map(([k, v]) => {
      const f = v as { fontWeight?: string };
      // RN on Android ignores fontWeight with custom fonts, so the weight lives in the family.
      return [k, { ...f, fontFamily: fontFamily(String(f.fontWeight ?? '400')), fontWeight: Platform.OS === 'web' ? f.fontWeight : undefined }];
    }),
  );
  return configureFonts({ config: config as Partial<MD3Theme['fonts']> });
}

export function usePaperTheme(): MD3Theme {
  const { scheme, c } = useTheme();
  return useMemo(() => {
    const base = scheme === 'dark' ? MD3DarkTheme : MD3LightTheme;
    return {
      ...base,
      roundness: 4,
      fonts: fonts(),
      colors: {
        ...base.colors,
        primary: c.primary,
        onPrimary: c.primaryFg,
        primaryContainer: c.primarySoft,
        onPrimaryContainer: c.primary,
        secondary: c.primary,
        onSecondary: c.primaryFg,
        secondaryContainer: c.primarySoft,
        onSecondaryContainer: c.primary,
        tertiary: c.credit,
        tertiaryContainer: c.creditSoft,
        error: c.debt,
        errorContainer: c.debtSoft,
        onErrorContainer: c.debt,
        background: c.bg,
        onBackground: c.fg,
        surface: c.surface,
        onSurface: c.fg,
        surfaceVariant: c.muted,
        onSurfaceVariant: c.mutedFg,
        outline: c.border,
        outlineVariant: c.border,
        backdrop: c.scrim,
        elevation: {
          level0: 'transparent',
          level1: c.surface,
          level2: c.elevated,
          level3: c.elevated,
          level4: c.elevated,
          level5: c.elevated,
        },
      },
    };
  }, [scheme, c]);
}

export function FairSharePaperProvider({ children }: { children: ReactNode }) {
  const theme = usePaperTheme();
  return (
    <PaperProvider theme={theme} settings={{ icon: (p) => <PaperIcon name={String(p.name)} color={p.color} size={p.size} /> }}>
      {children}
    </PaperProvider>
  );
}
