import { useState } from "react";
import {
  Pressable as RNPressable,
  type PressableProps as RNPressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { countRender, notePress } from "@/lib/perf";

export interface PressableProps extends Omit<RNPressableProps, "style"> {
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** How much the view dims while pressed. */
  dim?: number;
  haptic?: boolean;
}

/**
 * A pressable that dims while pressed, the app's only press feedback. No
 * scale or spring: motion only answers what the person did.
 *
 * The pressed state is kept here rather than in a style function, because a
 * style function drops the `style` given alongside a className.
 */
export function Pressable({
  dim = 0.6,
  haptic,
  onPress,
  onPressIn,
  onPressOut,
  style,
  disabled,
  ...props
}: PressableProps) {
  countRender();
  const [pressed, setPressed] = useState(false);
  return (
    <RNPressable
      {...props}
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        notePress();
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      style={[
        style,
        disabled ? { opacity: 0.45 } : pressed ? { opacity: dim } : null,
      ]}
    />
  );
}
