import type { ReactNode } from 'react';
import { View } from 'react-native';
import { motion } from '@/ui/motion';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import type { CurrencyMap } from '@/domain/balance';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { BalanceLines } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { ChevronRight, Pin } from '@/ui/Icon';
import { SelectCheck } from '@/ui/SelectionBar';

/** Rows slide in one after another the first time a list shows. */
export function enter(i: number, reduceMotion: boolean) {
  return motion(FadeInDown.delay(Math.min(i, 10) * 45).springify().damping(18).stiffness(180), reduceMotion);
}

export const layout = LinearTransition.springify().damping(20);

/** A person or group with their balance on the right. */
export function BalanceRow({
  index,
  name,
  color,
  leading,
  subtitle,
  net,
  onPress,
  onLongPress,
  selecting,
  selected,
  pinned,
  badge,
}: {
  index: number;
  name: string;
  color?: string | undefined;
  leading?: ReactNode;
  subtitle?: string | undefined;
  net: CurrencyMap;
  onPress: () => void;
  onLongPress?: () => void;
  /** Multi-select is on: a check replaces the arrow. */
  selecting?: boolean;
  selected?: boolean;
  pinned?: boolean;
  /** A small icon after the name (for example, "includes group balances"). */
  badge?: ReactNode;
}) {
  const { c, reduceMotion } = useTheme();
  const compact = useSettings((s) => s.density === 'compact');
  const owed = Object.values(net).some((v) => v > 0);
  const owe = Object.values(net).some((v) => v < 0);
  const hint = owed && owe ? 'Mixed' : owed ? 'Owes you' : owe ? 'You owe' : undefined;
  return (
    <Animated.View entering={enter(index, reduceMotion)} layout={layout}>
      <PressableScale
        onPress={onPress}
        {...(onLongPress ? { onLongPress, delayLongPress: 350 } : {})}
        accessibilityLabel={`${name}${pinned ? ', pinned' : ''}${hint ? `, ${hint.toLowerCase()}` : ', settled up'}`}
        {...(selecting ? { accessibilityRole: 'checkbox' as const, accessibilityState: { checked: !!selected } } : {})}
        style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? space.sm : space.md, paddingVertical: compact ? space.xs + 2 : space.md, paddingHorizontal: space.md, backgroundColor: selected ? c.primarySoft : c.surface, borderRadius: compact ? 14 : 18, borderWidth: 2, borderColor: selected ? c.primary : 'transparent' }}
      >
        {leading ?? <Avatar name={name} color={color} size={compact ? 34 : 44} />}
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {pinned ? <Pin size={13} color={c.primary} /> : null}
            <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </Text>
            {badge}
          </View>
          {subtitle || hint ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {subtitle ?? hint}
            </Text>
          ) : null}
        </View>
        {selecting ? null : <BalanceLines map={net} />}
        {selecting ? <SelectCheck selected={!!selected} /> : <ChevronRight size={18} color={c.mutedFg} />}
      </PressableScale>
    </Animated.View>
  );
}

/** Currency chips: the usual ones first, tap to pick. */
export function CurrencyChips({ value, options, onChange }: { value: string; options: string[]; onChange: (cur: string) => void }) {
  const { c } = useTheme();
  const list = [...new Set([value, ...options])];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Currency" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {list.map((cur) => {
        const on = cur === value;
        return (
          <PressableScale
            key={cur}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(cur)}
            style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? c.primary : c.muted }}
          >
            <Text variant="label" style={{ color: on ? c.primaryFg : c.fg }}>
              {cur}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}
