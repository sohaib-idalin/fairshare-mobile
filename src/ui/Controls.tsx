import { Switch as RNSwitch, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';
import { cn } from './cn';
import { useTheme } from './theme/ThemeProvider';

/** A row of two to four mutually exclusive choices. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <View className={cn('flex-row rounded-full bg-muted p-1', className)} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            // Idle segments take the track's colour: Android drops the radius when a
            // view with no background gets one later, which drew the choice square.
            className={cn('h-10 flex-1 items-center justify-center rounded-full', on ? 'bg-surface' : 'bg-muted')}
            haptic
          >
            <Text variant="label" weight="semibold" tone={on ? 'fg' : 'muted'} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A filter or choice chip. */
export function Chip({
  label,
  selected,
  onPress,
  icon,
  count,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: LucideIcon | undefined;
  count?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      hitSlop={6}
      className={cn('h-9 flex-row items-center gap-1.5 self-start rounded-full border px-3.5', selected ? 'border-primary bg-primary-soft' : 'border-border bg-surface')}
    >
      {icon ? <Icon icon={icon} size={16} tone={selected ? 'primary' : 'muted-fg'} /> : null}
      <Text variant="label" weight="semibold" tone={selected ? 'primary' : 'fg'}>
        {label}
      </Text>
      {count != null ? (
        <Text variant="caption" weight="semibold" tone={selected ? 'primary' : 'muted'}>
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Android switch in the accent colour. */
export function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const { c } = useTheme();
  return (
    <RNSwitch
      value={value}
      onValueChange={onChange}
      accessibilityLabel={label}
      trackColor={{ false: c('border'), true: c('primary', 0.55) }}
      thumbColor={value ? c('primary') : c('surface')}
    />
  );
}

/** A small count or status marker. */
export function Badge({ label, tone = 'primary' }: { label: string; tone?: 'primary' | 'debt' | 'credit' | 'warn' | 'muted' }) {
  const bg = { primary: 'bg-primary-soft', debt: 'bg-debt-soft', credit: 'bg-credit-soft', warn: 'bg-warn-soft', muted: 'bg-muted' }[tone];
  return (
    <View className={cn('self-start rounded-full px-2 py-0.5', bg)}>
      <Text variant="caption" weight="semibold" tone={tone === 'muted' ? 'muted' : tone}>
        {label}
      </Text>
    </View>
  );
}

/** The label above a block of content, with an optional action on the right. */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View className="mb-2 mt-6 flex-row items-center justify-between px-1">
      <Text variant="label" weight="semibold" tone="muted" accessibilityRole="header">
        {title}
      </Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button">
          <Text variant="label" weight="semibold" tone="primary">
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** What an empty list shows: an icon, one line on what goes here, and the way to add it. */
export function EmptyState({ icon, title, body, children }: { icon: LucideIcon; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <View className="items-center px-8 py-10">
      <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-primary-soft">
        <Icon icon={icon} size={28} tone="primary" />
      </View>
      <Text variant="title" className="text-center">
        {title}
      </Text>
      {body ? (
        <Text variant="body" tone="muted" className="mt-1 text-center">
          {body}
        </Text>
      ) : null}
      {children ? <View className="mt-5">{children}</View> : null}
    </View>
  );
}

/** A still placeholder block while data loads. It does not shimmer. */
export function Skeleton({ className }: { className?: string }) {
  return <View className={cn('rounded-md bg-muted', className)} />;
}
