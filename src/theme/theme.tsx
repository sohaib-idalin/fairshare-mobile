import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, useColorScheme } from 'react-native';
import { vars as cssVarStyle } from 'nativewind';
import { useEffect, useState } from 'react';
import { cssVars, palette, type Palette } from './tokens';
import { useSettings } from '@/state/settings';

export interface Theme {
  scheme: 'light' | 'dark';
  c: Palette;
  /** True when the system or the app setting asks for less motion. */
  reduceMotion: boolean;
  /** The colour variables for NativeWind classes (bg-surface, text-fg and so on). */
  vars: ReturnType<typeof cssVarStyle>;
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
    () => ({
      scheme,
      c: palette(scheme, accent),
      reduceMotion: appReduce || systemReduce,
      vars: cssVarStyle(cssVars(scheme, accent)),
    }),
    [scheme, accent, appReduce, systemReduce],
  );
  // On the web, sheets and dialogs render outside the app's root view, so the
  // variables also go on the page itself.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const root = document.documentElement;
    for (const [k, v] of Object.entries(cssVars(scheme, accent))) root.style.setProperty(k, v);
    root.classList.toggle('dark', scheme === 'dark');
  }, [scheme, accent]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme outside ThemeProvider');
  return t;
}
