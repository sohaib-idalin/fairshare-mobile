import { useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Check, X } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { haptic } from './haptics';
import { motion } from './motion';

export interface MultiSelect {
  active: boolean;
  ids: Set<string>;
  count: number;
  has: (id: string) => boolean;
  start: (id?: string) => void;
  toggle: (id: string) => void;
  setAll: (ids: string[]) => void;
  clear: () => void;
}

/** Long-press a row to start picking several, then tap to add or remove. */
export function useMultiSelect(): MultiSelect {
  const [active, setActive] = useState(false);
  const [ids, setIds] = useState<Set<string>>(new Set());
  const start = useCallback((id?: string) => {
    haptic.medium();
    setActive(true);
    setIds(id ? new Set([id]) : new Set());
  }, []);
  const toggle = useCallback((id: string) => {
    haptic.tap();
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const clear = useCallback(() => {
    setActive(false);
    setIds(new Set());
  }, []);
  return { active, ids, count: ids.size, has: (id) => ids.has(id), start, toggle, setAll: (all) => setIds(new Set(all)), clear };
}

/** A round tick shown at the start of a row while picking. */
export function SelectCheck({ selected }: { selected: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {selected ? <Check size={14} color={c.primaryFg} /> : null}
    </View>
  );
}

/** Floating bar at the bottom while picking several rows. */
export function SelectionBar({ sel, total, onSelectAll, children }: { sel: MultiSelect; total: number; onSelectAll?: () => void; children: ReactNode }) {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  if (!sel.active) return null;
  return (
    <Animated.View
      entering={motion(SlideInDown.springify().damping(18), reduceMotion)}
      exiting={motion(SlideOutDown.duration(160), reduceMotion)}
      style={{ position: 'absolute', left: space.md, right: space.md, bottom: insets.bottom + space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.elevated, borderRadius: radius.xl, padding: space.sm, paddingLeft: space.md, shadowColor: c.shadow, shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 10, borderWidth: 1, borderColor: c.border }}
    >
      <PressableScale accessibilityLabel="Stop picking" onPress={sel.clear} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
        <X size={20} color={c.fg} />
      </PressableScale>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" accessibilityLiveRegion="polite">
          {sel.count} picked
        </Text>
        {onSelectAll && sel.count < total ? (
          <PressableScale onPress={onSelectAll} hitSlop={8}>
            <Text variant="caption" tone="primary">
              Pick all {total}
            </Text>
          </PressableScale>
        ) : null}
      </View>
      {children}
    </Animated.View>
  );
}
