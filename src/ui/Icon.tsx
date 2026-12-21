import type { LucideIcon } from 'lucide-react-native';
import { countRender } from "@/lib/perf";
import { useTheme } from './theme/ThemeProvider';

export type IconTone = 'fg' | 'muted-fg' | 'primary' | 'primary-fg' | 'debt' | 'credit' | 'warn';

/** A lucide icon in a theme colour. */
export function Icon({ icon: I, size = 22, tone = 'fg', strokeWidth = 2 }: { icon: LucideIcon; size?: number; tone?: IconTone; strokeWidth?: number }) {
  countRender();
  const { c } = useTheme();
  return <I size={size} color={c(tone)} strokeWidth={strokeWidth} />;
}
