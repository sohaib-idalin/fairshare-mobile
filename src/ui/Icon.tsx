import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from './theme/ThemeProvider';

export type IconTone = 'fg' | 'muted-fg' | 'primary' | 'primary-fg' | 'debt' | 'debt-fg' | 'credit' | 'warn';

/** A lucide icon in a theme colour. */
export function Icon({ icon: I, size = 22, tone = 'fg', strokeWidth = 2 }: { icon: LucideIcon; size?: number; tone?: IconTone; strokeWidth?: number }) {
  const { c } = useTheme();
  return <I size={size} color={c(tone)} strokeWidth={strokeWidth} />;
}
