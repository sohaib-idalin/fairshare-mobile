import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { cn } from '@/lib/cn';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { Text } from './text';

export interface RowProps {
  onPress?: () => void;
  onLongPress?: () => void;
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  accessibilityLabel?: string;
  selected?: boolean;
  className?: string;
}

/**
 * The list row from the web app: its own card, the whole row is the target,
 * name and a muted line on the left, the figure on the right.
 */
export function Row({ onPress, onLongPress, leading, title, subtitle, trailing, accessibilityLabel, selected, className }: RowProps) {
  const { scheme } = useTheme();
  const compact = useSettings((s) => s.density === 'compact');
  const body = (
    <>
      {leading}
      <View className="min-w-0 flex-1">
        {typeof title === 'string' ? (
          <Text numberOfLines={1} className="text-[15px] leading-5 font-semibold">
            {title}
          </Text>
        ) : (
          title
        )}
        {subtitle ? (
          typeof subtitle === 'string' ? (
            <Text numberOfLines={1} className="mt-0.5 text-[13px] leading-[18px] text-muted-fg">
              {subtitle}
            </Text>
          ) : (
            subtitle
          )
        ) : null}
      </View>
      {trailing ? <View className="shrink-0 items-end">{trailing}</View> : null}
    </>
  );
  const cls = cn(
    'flex-row items-center gap-3 overflow-hidden rounded-lg border bg-surface',
    compact ? 'px-3.5 py-2' : 'px-4 py-3.5',
    selected ? 'border-primary bg-primary-soft' : 'border-border/60',
    className,
  );
  if (!onPress && !onLongPress) return <View className={cls}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
      onPress={onPress}
      {...(onLongPress ? { onLongPress, delayLongPress: 350 } : {})}
      android_ripple={{ color: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,20,40,0.06)', foreground: true }}
      className={cn(cls, 'web:hover:bg-elevated active:bg-muted/60')}
    >
      {body}
    </Pressable>
  );
}

/** A round soft-tinted icon holder, used as a row's leading item. */
export function IconCircle({ children, tone = 'primary', size = 40 }: { children: ReactNode; tone?: 'primary' | 'credit' | 'debt' | 'muted'; size?: number }) {
  const bg = { primary: 'bg-primary-soft/60', credit: 'bg-credit-soft', debt: 'bg-debt-soft', muted: 'bg-muted' }[tone];
  return (
    <View className={cn('items-center justify-center rounded-full', bg)} style={{ width: size, height: size }}>
      {children}
    </View>
  );
}
