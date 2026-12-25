import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { Icon } from './Icon';
import { cn } from './cn';
import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from './theme/ThemeProvider';
import { useSettings } from '@/features/settings/store';

/**
 * The active tab's pill grows out from the icon, as Android's own navigation
 * bar does, so the eye follows where you went. A firm spring, no wobble.
 */
function ActivePill({ on }: { on: boolean }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.value = reduced ? (on ? 1 : 0) : withSpring(on ? 1 : 0, { damping: 24, stiffness: 320 });
  }, [on, p, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 1.5), transform: [{ scaleX: 0.45 + 0.55 * p.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 999, backgroundColor: c('primary-soft') }, style]}
    />
  );
}
import { notePress } from '@/lib/perf';

export interface TabItem {
  name: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

/**
 * The Material 3 navigation bar from the web app: 80 dp tall, labels always
 * shown, a pill behind the active icon, a count badge on Activity.
 */
export function TabBar({
  items,
  activeName,
  onSelect,
}: {
  items: TabItem[];
  activeName: string;
  onSelect: (name: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const haptics = useSettings((st) => st.haptics);
  return (
    <View className="border-t border-border/50 bg-surface" style={{ paddingBottom: insets.bottom }} accessibilityRole="tablist">
      <View className="h-20 flex-row items-stretch">
        {items.map((it) => {
          const on = it.name === activeName;
          const badge = it.badge ?? 0;
          return (
            // The press shows on the pill around the icon only, like the web app,
            // never as a dimmed rectangle over the whole tab.
            <Pressable
              key={it.name}
              testID={`tab-${it.name}`}
              onPress={() => {
                notePress();
                if (haptics) Haptics.selectionAsync().catch(() => {});
                onSelect(it.name);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={badge > 0 ? `${it.label}, ${badge} new` : it.label}
              className="flex-1 items-center justify-center gap-1"
            >
              {({ pressed }) => (
                <>
                  {/* Android drops the corner radius when a view with no background later
                      gets one, so the pill always has a colour: the bar's own when idle. */}
                  <View className={cn('h-8 w-14 items-center justify-center rounded-full', pressed && !on ? 'bg-muted' : 'bg-surface')}>
                    <ActivePill on={on} />
                    <Icon icon={it.icon} size={22} tone={on ? 'primary' : 'muted-fg'} strokeWidth={on ? 2.4 : 2} />
                    {badge > 0 ? (
                      <View className="absolute -top-0.5 right-2.5 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-debt px-1">
                        <Text variant="caption" weight="bold" tone="on-debt" style={{ fontSize: 10, lineHeight: 12 }}>
                          {badge > 99 ? '99+' : String(badge)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text variant="caption" weight={on ? 'bold' : 'medium'} tone={on ? 'fg' : 'muted'} numberOfLines={1}>
                    {it.label}
                  </Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
