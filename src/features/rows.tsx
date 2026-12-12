import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { CurrencyMap } from '@/domain/balance';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Avatar } from '@/components/ui/avatar';
import { Row } from '@/components/ui/row';
import { Text as UIText } from '@/components/ui/text';
import { BalanceLines } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { Pin } from '@/ui/Icon';
import { SelectCheck } from '@/ui/SelectionBar';

/** Rows slide in one after another the first time a list shows. */
/** Lists appear at once: no slide-in per row. Kept so callers need no change. */
export function enter(_i: number, _reduceMotion: boolean): undefined {
  return undefined;
}

export const layout = undefined;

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
  const { c } = useTheme();
  const owed = Object.values(net).some((v) => v > 0);
  const owe = Object.values(net).some((v) => v < 0);
  const hint = owed && owe ? 'Mixed' : owed ? 'Owes you' : owe ? 'You owe' : undefined;
  return (
    <Row
      onPress={onPress}
      {...(onLongPress ? { onLongPress } : {})}
      selected={!!selected}
      accessibilityLabel={`${name}${pinned ? ', pinned' : ''}${hint ? `, ${hint.toLowerCase()}` : ', settled up'}`}
      leading={leading ?? <Avatar name={name} color={color} />}
      title={
        <View className="flex-row items-center gap-1">
          {pinned ? <Pin size={13} color={c.primary} /> : null}
          <UIText numberOfLines={1} className="shrink text-[15px] leading-5 font-semibold">
            {name}
          </UIText>
          {badge}
        </View>
      }
      subtitle={subtitle}
      trailing={selecting ? <SelectCheck selected={!!selected} /> : <BalanceLines map={net} variant="label" />}
    />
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
