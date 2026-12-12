import { useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import Swipeable, { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import type { LucideIcon } from 'lucide-react-native';
import { Icon } from './Icon';
import { Text } from './Text';
import { cn } from './cn';

export interface SwipeAction {
  icon: LucideIcon;
  label: string;
  tone: 'primary' | 'credit' | 'debt';
  onAction: () => void;
}

const bg = { primary: 'bg-primary', credit: 'bg-credit', debt: 'bg-debt' } as const;

function ActionFace({ action, side }: { action: SwipeAction; side: 'left' | 'right' }) {
  return (
    <View className={cn('w-28 flex-row items-center gap-2 rounded-lg px-5', bg[action.tone], side === 'left' ? 'justify-start' : 'justify-end')}>
      <Icon icon={action.icon} size={20} tone="primary-fg" />
      <Text variant="label" weight="semibold" tone="on-primary">
        {action.label}
      </Text>
    </View>
  );
}

/**
 * A row that can be swiped: right for one action, left for another. Letting
 * go past the halfway mark runs the action and the row springs back. Both
 * actions are also reachable without swiping (long press or the detail page).
 */
export function SwipeRow({ children, swipeRight, swipeLeft }: { children: ReactNode; swipeRight?: SwipeAction | undefined; swipeLeft?: SwipeAction | undefined }) {
  const ref = useRef<SwipeableMethods>(null);
  if (!swipeRight && !swipeLeft) return <>{children}</>;
  return (
    <Swipeable
      ref={ref}
      friction={1.6}
      overshootFriction={8}
      leftThreshold={72}
      rightThreshold={72}
      {...(swipeRight ? { renderLeftActions: () => <ActionFace action={swipeRight} side="left" /> } : {})}
      {...(swipeLeft ? { renderRightActions: () => <ActionFace action={swipeLeft} side="right" /> } : {})}
      onSwipeableOpen={(dir) => {
        ref.current?.close();
        // Swiping to the right reveals the left actions.
        if (dir === SwipeDirection.RIGHT) swipeRight?.onAction();
        else swipeLeft?.onAction();
      }}
    >
      {children}
    </Swipeable>
  );
}
