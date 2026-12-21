import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { LucideIcon } from "lucide-react-native";
import { Icon } from "./Icon";
import { Text } from "./Text";
import { cn } from "./cn";

export interface SwipeAction {
  icon: LucideIcon;
  label: string;
  tone: "primary" | "credit" | "debt";
  onAction: () => void;
}

/** Past this the action runs when you let go. */
const COMMIT_PX = 72;
/** The row moves no further than this. */
const MAX_PX = 96;
/** Below this a touch is a tap or a scroll, not a swipe. */
const ENGAGE_PX = 12;
/** A quick flick past this distance runs the action too, as on Android lists. */
const FLICK_PX = 32;
const FLICK_SPEED = 900;

const bg = {
  primary: "bg-primary",
  credit: "bg-credit",
  debt: "bg-debt",
} as const;

/** The coloured layer behind the row. It shows only while the row is moved. */
function Behind({
  action,
  side,
  dx,
}: {
  action: SwipeAction;
  side: "left" | "right";
  dx: SharedValue<number>;
}) {
  const layer = useAnimatedStyle(() => ({
    opacity: side === "left" ? (dx.value > 0 ? 1 : 0) : dx.value < 0 ? 1 : 0,
  }));
  const label = useAnimatedStyle(() => ({
    opacity: Math.abs(dx.value) >= COMMIT_PX ? 1 : 0,
  }));
  return (
    // Layout classes sit on plain views: the web build doesn't apply them to
    // animated ones, which would put this layer in the row's flow.
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, layer]}
    >
      <View
        className={cn(
          "flex-1 flex-row items-center gap-1.5 overflow-hidden px-5",
          bg[action.tone],
          side === "left" ? "justify-start" : "justify-end",
        )}
      >
        <Icon icon={action.icon} size={18} tone="primary-fg" />
        <Animated.View style={label}>
          <Text variant="label" weight="semibold" tone="on-primary">
            {action.label}
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/**
 * A row that can be swiped, as in the web app: drag right for one action, left
 * for the other. The colour behind the row shows only while you drag, its
 * label appears once letting go would run it, and the row glides back after.
 * A vertical drag is left to the list's scroll. Each action is also reachable
 * without a swipe, by a press or on the detail page.
 */
export function SwipeRow({
  children,
  swipeRight,
  swipeLeft,
}: {
  children: ReactNode;
  swipeRight?: SwipeAction | undefined;
  swipeLeft?: SwipeAction | undefined;
}) {
  const dx = useSharedValue(0);
  const reduced = useReducedMotion();
  // The coloured layers behind the row are drawn only once a finger touches
  // it. A long list used to build two hidden layers for every row on opening.
  const [armed, setArmed] = useState(false);
  const canRight = !!swipeRight;
  const canLeft = !!swipeLeft;
  const runRight = () => swipeRight?.onAction();
  const runLeft = () => swipeLeft?.onAction();

  const pan = Gesture.Pan()
    .activeOffsetX([-ENGAGE_PX, ENGAGE_PX])
    .failOffsetY([-ENGAGE_PX, ENGAGE_PX])
    .onUpdate((e) => {
      // Only the directions that have an action behind them move the row.
      const limited =
        e.translationX > 0
          ? canRight
            ? e.translationX
            : 0
          : canLeft
            ? e.translationX
            : 0;
      dx.value = Math.max(-MAX_PX, Math.min(MAX_PX, limited));
    })
    .onEnd((e) => {
      const flick = Math.abs(e.velocityX) >= FLICK_SPEED;
      if (
        dx.value >= COMMIT_PX ||
        (flick && e.velocityX > 0 && dx.value >= FLICK_PX)
      )
        scheduleOnRN(runRight);
      else if (
        dx.value <= -COMMIT_PX ||
        (flick && e.velocityX < 0 && dx.value <= -FLICK_PX)
      )
        scheduleOnRN(runLeft);
    })
    .onFinalize(() => {
      dx.value = reduced
        ? 0
        : withTiming(0, { duration: 200, easing: Easing.bezier(0.2, 0, 0, 1) });
    });

  const row = useAnimatedStyle(() => ({
    transform: [{ translateX: dx.value }],
  }));

  if (!swipeRight && !swipeLeft) return <>{children}</>;
  return (
    <View onTouchStart={armed ? undefined : () => setArmed(true)}>
      {armed && swipeRight ? <Behind action={swipeRight} side="left" dx={dx} /> : null}
      {armed && swipeLeft ? <Behind action={swipeLeft} side="right" dx={dx} /> : null}
      <GestureDetector gesture={pan}>
        <Animated.View style={row}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}
