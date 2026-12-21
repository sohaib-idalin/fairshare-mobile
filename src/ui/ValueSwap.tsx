import { useEffect, useRef, type ReactNode } from "react";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { EASE_EMPHASIZED } from "./motion";

const SWAP_MS = 260;
const RISE = 8;

/**
 * Plays a short rise when a balance changes, so after adding an expense or
 * settling up the eye sees the number change instead of missing it. Nothing
 * moves when the page first draws: that's the page fade's job.
 *
 * Driven by a shared value (like the page fade) rather than a layout
 * animation, so the figure can never be left hidden mid-animation.
 */
export function ValueSwap({ value, children }: { value: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(1);
  const shown = useRef(value);
  useEffect(() => {
    if (shown.current === value) return;
    shown.current = value;
    if (reduced) return;
    t.set(0);
    t.set(withTiming(1, { duration: SWAP_MS, easing: EASE_EMPHASIZED }));
  }, [value, reduced, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateY: (1 - t.value) * RISE }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
