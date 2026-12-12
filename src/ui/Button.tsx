import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';

export type ButtonKind = 'primary' | 'tonal' | 'ghost' | 'danger' | 'outline';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: ReactNode;
  disabled?: boolean;
  busy?: boolean;
  size?: 'md' | 'lg' | 'sm';
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}

export function Button({ label, onPress, kind = 'primary', icon, disabled, busy, size = 'md', style, accessibilityHint }: ButtonProps) {
  const { c } = useTheme();
  const bg = { primary: c.primary, tonal: c.primarySoft, ghost: 'transparent', danger: c.debtSoft, outline: 'transparent' }[kind];
  const fg = { primary: c.primaryFg, tonal: c.primary, ghost: c.primary, danger: c.debt, outline: c.fg }[kind];
  const h = { sm: 36, md: 48, lg: 56 }[size];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      {...(accessibilityHint ? { accessibilityHint } : {})}
      style={[
        styles.base,
        { backgroundColor: bg, minHeight: h, paddingHorizontal: size === 'sm' ? 14 : 20 },
        kind === 'outline' && { borderWidth: 1, borderColor: c.border },
        (disabled || busy) && { opacity: 0.5 },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon}
          <Text variant={size === 'sm' ? 'label' : 'bodyStrong'} style={{ color: fg }}>
            {label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
