import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Surface, TouchableRipple } from 'react-native-paper';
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
  const { scheme, c } = useTheme();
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
  // Paper variant: a Material You surface card with a ripple, no hairline.
  const inner = cn('flex-row items-center gap-3', compact ? 'px-3.5 py-2' : 'px-4 py-3.5');
  const card = (
    <Surface
      elevation={selected ? 0 : 1}
      mode="flat"
      style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: selected ? c.primarySoft : c.surface, borderWidth: selected ? 1.5 : 0, borderColor: c.primary }}
    >
      {!onPress && !onLongPress ? (
        <View className={inner}>{body}</View>
      ) : (
        <TouchableRipple
          accessibilityRole="button"
          {...(accessibilityLabel ? { accessibilityLabel } : {})}
          {...(onPress ? { onPress } : {})}
          {...(onLongPress ? { onLongPress, delayLongPress: 350 } : {})}
          rippleColor={scheme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(15,20,40,0.08)'}
          borderless
        >
          <View className={inner}>{body}</View>
        </TouchableRipple>
      )}
    </Surface>
  );
  return className ? <View className={className}>{card}</View> : card;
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
