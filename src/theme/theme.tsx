import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { useEffect, useState } from 'react';
import { palette, type Palette } from './tokens';
import { useSettings } from '@/state/settings';

export interface Theme {
  scheme: 'light' | 'dark';
  c: Palette;
  /** True when the system or the app setting asks for less motion. */
  reduceMotion: boolean;
}

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const pref = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const appReduce = useSettings((s) => s.reduceMotion);
  const [systemReduce, setSystemReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setSystemReduce);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduce);
    return () => sub.remove();
  }, []);
  const scheme: 'light' | 'dark' = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  const value = useMemo<Theme>(
    () => ({ scheme, c: palette(scheme, accent), reduceMotion: appReduce || systemReduce }),
    [scheme, accent, appReduce, systemReduce],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme outside ThemeProvider');
  return t;
}
