import type { ReactNode } from 'react';
import { View, type AccessibilityRole } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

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
  const fg = active ? (tone === 'soft' ? c.primary : c.primaryFg) : c.fg;
  const bg = active ? (tone === 'soft' ? c.primarySoft : c.primary) : c.muted;
  return (
    <PressableScale
      accessibilityRole={role}
      accessibilityState={role === 'checkbox' ? { checked: !!active } : { selected: !!active }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      scaleTo={0.95}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 38,
        paddingHorizontal: 13,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: bg,
        borderWidth: tone === 'soft' ? 1.5 : 0,
        borderColor: active ? c.primary : 'transparent',
      }}
    >
      {typeof icon === 'function' ? icon(fg) : icon}
      <Text variant="label" style={{ color: fg }} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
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
