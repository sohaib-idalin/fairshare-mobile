import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { cn } from './cn';
import { useSettings } from '@/features/settings/store';

export interface ListRowProps {
  title: string;
  subtitle?: string | ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  className?: string;
  testID?: string;
}

/** The core row: the whole row is the touch target, at least 64 dp tall. */
export function ListRow({ title, subtitle, leading, trailing, onPress, onLongPress, accessibilityLabel, className, testID }: ListRowProps) {
  const compact = useSettings((s) => s.density === 'compact');
  const body = (
    <View className={cn('flex-row items-center gap-3 px-4', compact ? 'min-h-12 py-2' : 'min-h-16 py-3', className)}>
      {leading}
      <View className="min-w-0 flex-1">
        <Text variant="title" numberOfLines={1}>
          {title}
        </Text>
        {typeof subtitle === 'string' ? (
          <Text variant="label" tone="muted" weight="normal" numberOfLines={1} className="mt-0.5">
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {trailing}
    </View>
  );
  if (!onPress && !onLongPress) return body;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} testID={testID} dim={0.7}>
      {body}
    </Pressable>
  );
}
