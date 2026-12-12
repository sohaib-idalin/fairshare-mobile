import type { ReactNode } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/theme';
import { haptic } from './haptics';

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Kept for older callers; presses no longer shrink. */
  scaleTo?: number;
  /** Give a light tap of haptic feedback on press. */
  feedback?: boolean;
}

/**
 * Anything tappable. Android shows its own ripple; the web and iOS dim a
 * little under the finger. No bounce: the feedback is instant and calm.
 */
export function PressableScale({ children, style, scaleTo: _scaleTo, feedback = true, onPress, ...rest }: PressableScaleProps) {
  const { scheme } = useTheme();
  const ripple = scheme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(15,20,40,0.08)';
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: ripple, foreground: true }}
      {...rest}
      onPress={(e) => {
        if (feedback) haptic.tap();
        onPress?.(e);
      }}
      style={({ pressed }) => [style, Platform.OS !== 'android' && pressed ? { opacity: 0.72 } : null]}
    >
      {children}
    </Pressable>
  );
}
