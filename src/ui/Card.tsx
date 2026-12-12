import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Surface, TouchableRipple } from 'react-native-paper';
import { cn } from '@/lib/cn';
import { useTheme } from '@/theme/theme';

/** Paper variant: a Material You surface card, with a ripple when it can be tapped. */
export function Card({ children, style, onPress, accessibilityLabel, className }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string; className?: string }) {
  const { c, scheme } = useTheme();
  const inner = <View className={cn('p-4', className)}>{children}</View>;
  return (
    <Surface elevation={1} mode="flat" style={[{ borderRadius: 16, overflow: 'hidden', backgroundColor: c.surface }, style]}>
      {onPress ? (
        <TouchableRipple
          accessibilityRole="button"
          onPress={onPress}
          borderless
          rippleColor={scheme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(15,20,40,0.08)'}
          {...(accessibilityLabel ? { accessibilityLabel } : {})}
        >
          {inner}
        </TouchableRipple>
      ) : (
        inner
      )}
    </Surface>
  );
}
