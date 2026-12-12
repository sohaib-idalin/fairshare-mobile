import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';
import { vars } from 'nativewind';
import { color, palette, type Accent, type Scheme } from './tokens';

type Theme = { scheme: Scheme; accent: Accent; c: (name: string, alpha?: number) => string };

const ThemeContext = createContext<Theme | null>(null);

/** Sets the colour variables for the whole app from the theme and accent settings. */
export function ThemeProvider({
  children,
  theme = 'system',
  accent = 'indigo',
}: {
  children: ReactNode;
  theme?: 'light' | 'dark' | 'system';
  accent?: Accent;
}) {
  const system = useColorScheme();
  const scheme: Scheme = theme === 'system' ? (system === 'dark' ? 'dark' : 'light') : theme;
  const value = useMemo(() => {
    const p = palette(scheme, accent);
    const style = vars(Object.fromEntries(Object.entries(p).map(([k, v]) => [`--${k}`, v])));
    return { theme: { scheme, accent, c: (name: string, alpha?: number) => color(p, name, alpha) }, style };
  }, [scheme, accent]);
  return (
    <ThemeContext.Provider value={value.theme}>
      <View style={[{ flex: 1 }, value.style]}>{children}</View>
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme outside ThemeProvider');
  return t;
}
