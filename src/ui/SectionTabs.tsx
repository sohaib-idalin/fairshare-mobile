import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View, useWindowDimensions, type LayoutRectangle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing, useReducedMotion } from 'react-native-reanimated';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';
import { cn } from './cn';

export interface SectionTab<T extends string> {
  value: T;
  label: string;
  icon: LucideIcon;
}

/** Below this width five labelled tabs don't fit, so inactive tabs show their icon only. */
const COMPACT_BELOW = 420;
/** Below this even one label and four icons overflow, so every tab is an icon. */
const ICONS_ONLY_BELOW = 340;

/**
 * The web app's section tabs: a muted track with a white pill that slides to
 * the active tab. No tab is ever hidden past the screen's edge: on a phone the
 * inactive tabs drop to their icon so all five fit, and the strip still
 * scrolls, keeping the active tab in view, on the narrowest screens.
 */
export function SectionTabs<T extends string>({
  items,
  value,
  onChange,
  testIDPrefix,
}: {
  items: SectionTab<T>[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix: string;
}) {
  const { width } = useWindowDimensions();
  const compact = width < COMPACT_BELOW;
  const iconsOnly = width < ICONS_ONLY_BELOW;
  const reduced = useReducedMotion();
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const [boxes, setBoxes] = useState<Partial<Record<T, LayoutRectangle>>>({});
  const left = useSharedValue(0);
  const w = useSharedValue(0);
  const shown = useSharedValue(0);

  const active = boxes[value];
  useEffect(() => {
    if (!active) return;
    const cfg = { duration: reduced ? 0 : 300, easing: Easing.bezier(0.2, 0, 0, 1) };
    if (shown.value === 0) {
      left.value = active.x;
      w.value = active.width;
      shown.value = 1;
    } else {
      left.value = withTiming(active.x, cfg);
      w.value = withTiming(active.width, cfg);
    }
    strip.current?.scrollTo({ x: Math.max(0, active.x - 12), animated: !reduced });
  }, [active, reduced, left, w, shown]);

  const pill = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: left.value }], width: w.value }));

  return (
    <ScrollView
      ref={strip}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      contentContainerClassName="grow"
    >
      <View className="grow flex-row gap-1 rounded-full bg-muted p-1">
        <Animated.View
          pointerEvents="none"
          style={[{ position: "absolute", top: 4, bottom: 4, left: 0 }, pill]}
        >
          <View className="flex-1 rounded-full border border-border/60 bg-surface" style={{ elevation: 1 }} />
        </Animated.View>
        {items.map((t) => {
          const on = t.value === value;
          const hideLabel = iconsOnly || (compact && !on);
          return (
            <Pressable
              key={t.value}
              testID={`${testIDPrefix}-${t.value}`}
              onPress={() => onChange(t.value)}
              onLayout={(e) => {
                const box = e.nativeEvent.layout;
                setBoxes((b) => (b[t.value]?.x === box.x && b[t.value]?.width === box.width ? b : { ...b, [t.value]: box }));
              }}
              accessibilityRole="tab"
              accessibilityLabel={t.label}
              accessibilityState={{ selected: on }}
              dim={0.6}
              className={cn('min-h-[40px] grow flex-row items-center justify-center gap-1.5 rounded-full', hideLabel ? 'px-3' : 'px-3.5')}
            >
              <Icon icon={t.icon} size={16} tone={on ? 'primary' : 'muted-fg'} strokeWidth={on ? 2.4 : 2} />
              {hideLabel ? null : (
                <Text variant="label" weight="semibold" tone={on ? 'primary' : 'muted'} numberOfLines={1}>
                  {t.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
