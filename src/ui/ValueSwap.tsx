import type { ReactNode } from "react";
import Animated, {
  LayoutAnimationConfig,
  ReduceMotion,
  withTiming,
  type EntryAnimationsValues,
  type ExitAnimationsValues,
} from "react-native-reanimated";
import { EASE_EMPHASIZED } from "./motion";

const IN_MS = 240;
const OUT_MS = 140;
const RISE = 8;

/** The new figure rises the last few pixels into place as it fades in. */
const enter = (_: EntryAnimationsValues) => {
  "worklet";
  return {
    initialValues: { opacity: 0, transform: [{ translateY: RISE }] },
    animations: {
      opacity: withTiming(1, { duration: IN_MS, easing: EASE_EMPHASIZED, reduceMotion: ReduceMotion.System }),
      transform: [{ translateY: withTiming(0, { duration: IN_MS, easing: EASE_EMPHASIZED, reduceMotion: ReduceMotion.System }) }],
    },
  };
};

/** The old figure leaves upwards, shorter and quieter than the new one arrives. */
const leave = (_: ExitAnimationsValues) => {
  "worklet";
  return {
    initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
    animations: {
      opacity: withTiming(0, { duration: OUT_MS, reduceMotion: ReduceMotion.System }),
      transform: [{ translateY: withTiming(-RISE, { duration: OUT_MS, reduceMotion: ReduceMotion.System }) }],
    },
  };
};

/**
 * Swaps a balance for its new value with a short rise, so after adding an
 * expense or settling up the eye sees the number change instead of missing
 * it. Nothing moves when the page first draws: that's the page fade's job.
 */
export function ValueSwap({ value, children }: { value: string; children: ReactNode }) {
  return (
    <LayoutAnimationConfig skipEntering>
      <Animated.View key={value} entering={enter} exiting={leave}>
        {children}
      </Animated.View>
    </LayoutAnimationConfig>
  );
}
