import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';
import { cn } from './cn';
import { useSettings } from '@/features/settings/store';

/**
 * A ledger line: rows sit on the page itself, split by hairlines, rather than
 * each in its own card. A check circle shows while selecting.
 */
export function CardRow({
  leading,
  title,
  titleIcons,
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
  leading: ReactNode;
  title: string;
  titleIcons?: { before?: ReactNode; after?: ReactNode };
  subtitle?: ReactNode;
  trailing?: ReactNode;
  actions?: ReactNode;
  selecting?: boolean;
  selected?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel: string;
  testID?: string;
}) {
  const compact = useSettings((s) => s.density === 'compact');
  return (
    <Pressable
      onPress={onPress}
      {...(onLongPress ? { onLongPress } : {})}
      dim={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selecting ? { selected: !!selected } : {}}
      testID={testID}
      className={cn('flex-row items-center gap-3 border-b pl-1 pr-0', compact ? 'min-h-[58px] py-2' : 'min-h-[70px] py-3', selected ? 'border-primary/30 bg-primary-soft' : 'border-border/70 bg-bg')}
    >
      {selecting ? (
        <View className={cn('h-6 w-6 items-center justify-center rounded-full border-2', selected ? 'border-primary bg-primary' : 'border-border')}>
          {selected ? <Icon icon={Check} size={14} tone="primary-fg" strokeWidth={3} /> : null}
        </View>
      ) : null}
      {leading}
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          {titleIcons?.before}
          <Text variant="title" numberOfLines={1} className="shrink">
            {title}
          </Text>
          {titleIcons?.after}
        </View>
        {typeof subtitle === 'string' ? (
          <Text variant="label" tone="muted" weight="normal" numberOfLines={1} className="mt-0.5">
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {actions}
      {trailing ? <View className="max-w-[45%] pr-1">{trailing}</View> : null}
    </Pressable>
  );
}
