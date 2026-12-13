import { useRef, type ReactNode } from "react";
import Swipeable, {
  SwipeDirection,
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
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

const bg = {
  primary: "bg-primary",
  credit: "bg-credit",
  debt: "bg-debt",
} as const;

/**
 * The coloured action behind the row. It is fully hidden at rest, so nothing
 * shows around the card's edges, and appears only while the row is dragged
 * toward it.
 */
function ActionFace({
  action,
  side,
  drag,
}: {
  action: SwipeAction;
  side: "left" | "right";
  drag: SharedValue<number>;
}) {
  const shown = useAnimatedStyle(() => ({
    opacity:
      side === "left" ? (drag.value > 1 ? 1 : 0) : drag.value < -1 ? 1 : 0,
  }));
  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      className={cn(
        "w-28 flex-row items-center gap-2 rounded-lg px-5",
        bg[action.tone],
        side === "left" ? "justify-start" : "justify-end",
      )}
      style={shown}
    >
      <Icon icon={action.icon} size={20} tone="primary-fg" />
      <Text variant="label" weight="semibold" tone="on-primary">
        {action.label}
      </Text>
    </Animated.View>
  );
}

/**
 * A row that can be swiped: right for one action, left for another. The
 * colour behind shows only while you drag; letting go past the mark runs the
 * action and the row springs back. Both actions are also reachable without
 * swiping (a press, a long press or the detail page).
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
  const ref = useRef<SwipeableMethods>(null);
  if (!swipeRight && !swipeLeft) return <>{children}</>;
  return (
    <Swipeable
      ref={ref}
      friction={1.6}
      overshootFriction={8}
      leftThreshold={COMMIT_PX}
      rightThreshold={COMMIT_PX}
      {...(swipeRight
        ? {
            renderLeftActions: (
              _p: SharedValue<number>,
              drag: SharedValue<number>,
            ) => <ActionFace action={swipeRight} side="left" drag={drag} />,
          }
        : {})}
      {...(swipeLeft
        ? {
            renderRightActions: (
              _p: SharedValue<number>,
              drag: SharedValue<number>,
            ) => <ActionFace action={swipeLeft} side="right" drag={drag} />,
          }
        : {})}
      onSwipeableOpen={(dir) => {
        ref.current?.close();
        // Swiping to the right reveals the left action.
        if (dir === SwipeDirection.RIGHT) swipeRight?.onAction();
        else swipeLeft?.onAction();
      }}
    >
      {children}
    </Swipeable>
  );
}
