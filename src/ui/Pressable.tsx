import { useState } from "react";
import {
  Platform,
  Pressable as RNPressable,
  type PressableProps as RNPressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useTheme } from "./theme/ThemeProvider";
import { useSettings } from "@/features/settings/store";
import { notePress } from "@/lib/perf";

export interface PressableProps extends Omit<RNPressableProps, "style"> {
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** How much the view dims while pressed. */
  dim?: number;
  haptic?: boolean;
}

/**
 * The app's one press feedback. On Android it's the system ripple, spreading
 * from the finger in the shape of the control, as every native app does; on
 * the web it dims while pressed. `dim={1}` means no feedback at all (a scrim).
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
  const [pressed, setPressed] = useState(false);
  const { c } = useTheme();
  const ripple = Platform.OS === "android" && dim < 1;
  // The Haptics switch in Settings turns off taps' buzz too, not only saves'.
  const buzz = useSettings((st) => st.haptics) && haptic;
  return (
    <RNPressable
      {...props}
      android_ripple={ripple ? { color: c("fg", 0.1), borderless: false } : undefined}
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
        if (buzz) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      style={[
        style,
        disabled
          ? { opacity: 0.45 }
          : pressed && !ripple
            ? { opacity: dim }
            : null,
      ]}
    />
  );
}
