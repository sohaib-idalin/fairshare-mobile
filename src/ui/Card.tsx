import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { PressableScale } from './PressableScale';

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const { c, scheme } = useTheme();
  const base: ViewStyle = {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    borderWidth: scheme === 'dark' ? 1 : 0,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOpacity: scheme === 'dark' ? 0 : 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: scheme === 'dark' ? 0 : 1,
  };
  if (onPress) {
    return (
      <PressableScale onPress={onPress} scaleTo={0.985} style={[base, style]} {...(accessibilityLabel ? { accessibilityLabel } : {})}>
        {children}
      </PressableScale>
    );
  }
  return <View style={[base, style]}>{children}</View>;
}
