import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Check, Layers, Pin } from 'lucide-react-native';
import { Pressable } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { Icon } from '@/ui/Icon';
import { Avatar } from '@/ui/Avatar';
import { cn } from '@/ui/cn';

/** One friend as its own card: avatar, name, a hint line and the balance. */
export function FriendRow({
  name,
  color,
  pinned,
  hasGroup,
  subtitle,
  trailing,
  actions,
  selecting,
  selected,
  onPress,
  onLongPress,
  accessibilityLabel,
  testID,
}: {
  name: string;
  color?: string | undefined;
  pinned?: boolean | undefined;
  hasGroup?: boolean | undefined;
  subtitle?: string | undefined;
  trailing?: ReactNode;
  actions?: ReactNode;
  selecting?: boolean;
  selected?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel: string;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      {...(onLongPress ? { onLongPress } : {})}
      dim={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selecting ? { selected: !!selected } : {}}
      testID={testID}
      className={cn('min-h-[72px] flex-row items-center gap-3 rounded-lg border bg-surface py-3 pl-4 pr-2', selected ? 'border-primary bg-primary-soft/40' : 'border-border/60')}
    >
      {selecting ? (
        <View className={cn('h-6 w-6 items-center justify-center rounded-full border-2', selected ? 'border-primary bg-primary' : 'border-border')}>
          {selected ? <Icon icon={Check} size={14} tone="primary-fg" strokeWidth={3} /> : null}
        </View>
      ) : null}
      <Avatar name={name} color={color} />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          {pinned ? <Icon icon={Pin} size={13} tone="primary" /> : null}
          <Text variant="title" numberOfLines={1} className="shrink">
            {name}
          </Text>
          {hasGroup ? <Icon icon={Layers} size={13} tone="muted-fg" /> : null}
        </View>
        {subtitle ? (
          <Text variant="label" tone="muted" weight="normal" numberOfLines={1} className="mt-0.5">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actions}
      <View className="max-w-[45%] pr-2">{trailing}</View>
    </Pressable>
  );
}
