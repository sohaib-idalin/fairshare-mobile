import type { ReactNode } from 'react';
import { View } from 'react-native';
import { motion } from '@/ui/motion';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import type { CurrencyMap } from '@/domain/balance';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { BalanceLines } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { ChevronRight } from '@/ui/Icon';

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
}: {
  index: number;
  name: string;
  color?: string | undefined;
  leading?: ReactNode;
  subtitle?: string | undefined;
  net: CurrencyMap;
  onPress: () => void;
}) {
  const { c, reduceMotion } = useTheme();
  const owed = Object.values(net).some((v) => v > 0);
  const owe = Object.values(net).some((v) => v < 0);
  const hint = owed && owe ? 'Mixed' : owed ? 'Owes you' : owe ? 'You owe' : undefined;
  return (
    <Animated.View entering={enter(index, reduceMotion)} layout={layout}>
      <PressableScale
        onPress={onPress}
        accessibilityLabel={`${name}${hint ? `, ${hint.toLowerCase()}` : ', settled up'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.md, backgroundColor: c.surface, borderRadius: 18 }}
      >
        {leading ?? <Avatar name={name} color={color} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
          </Text>
          {subtitle || hint ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {subtitle ?? hint}
            </Text>
          ) : null}
        </View>
        <BalanceLines map={net} />
        <ChevronRight size={18} color={c.mutedFg} />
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
