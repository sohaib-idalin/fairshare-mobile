import type { ReactNode } from 'react';
import { View, type AccessibilityRole } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Chip as PaperChip } from 'react-native-paper';

/** A rounded choice. `active` fills it with the brand colour. */
export function Chip({
  label,
  active,
  onPress,
  icon,
  role = 'button',
  accessibilityLabel,
  tone = 'default',
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  icon?: ReactNode | ((color: string) => ReactNode);
  role?: AccessibilityRole;
  accessibilityLabel?: string;
  tone?: 'default' | 'soft';
}) {
  const { c } = useTheme();
  const fg = active ? c.primary : c.fg;
  // Paper variant: a Material You filter chip (outlined, tonal when selected).
  return (
    <PaperChip
      mode={active ? 'flat' : 'outlined'}
      selected={!!active}
      showSelectedCheck={false}
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={role === 'checkbox' ? { checked: !!active } : { selected: !!active }}
      accessibilityLabel={accessibilityLabel ?? label}
      {...(icon ? { icon: ({ color }: { color: string }) => (typeof icon === 'function' ? icon(active ? c.primary : color) : icon) } : {})}
      style={{ backgroundColor: active ? c.primarySoft : 'transparent', borderColor: active ? c.primarySoft : c.border, borderRadius: 10 }}
      textStyle={{ fontFamily: 'Inter_500Medium', fontSize: 13, color: fg, marginVertical: 6 }}
      compact
    >
      {label}
    </PaperChip>
  );
}

/** Chips that wrap onto as many lines as they need. */
export function ChipRow({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {children}
    </View>
  );
}
