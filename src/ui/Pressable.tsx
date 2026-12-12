import { Pressable as RNPressable, type PressableProps as RNPressableProps, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

export interface PressableProps extends Omit<RNPressableProps, 'style'> {
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** How much the view dims while pressed. */
  dim?: number;
  haptic?: boolean;
}

/**
 * A pressable that dims while pressed, the app's only press feedback. No
 * scale or spring: motion only answers what the person did.
 */
export function Pressable({ dim = 0.6, haptic, onPress, style, disabled, ...props }: PressableProps) {
  return (
    <RNPressable
      {...props}
      disabled={disabled}
      onPress={(e) => {
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      style={({ pressed }) => [style, disabled ? { opacity: 0.45 } : pressed ? { opacity: dim } : null]}
    />
  );
}
