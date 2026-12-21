import { ActivityIndicator, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon, type IconTone } from './Icon';
import { cn } from './cn';
import { useTheme } from './theme/ThemeProvider';

/** `onInk` and `outlineOnInk` sit on the dark ledger slab. */
export type ButtonVariant = 'primary' | 'tonal' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'onInk' | 'outlineOnInk';
type Size = 'sm' | 'md' | 'lg';

const box: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  tonal: 'bg-primary-soft',
  secondary: 'bg-muted',
  outline: 'border border-fg/20',
  ghost: '',
  danger: 'bg-debt',
  onInk: 'bg-ink-fg',
  outlineOnInk: 'border border-ink-fg/30',
};
const ink: Record<ButtonVariant, IconTone> = {
  primary: 'primary-fg',
  tonal: 'primary',
  secondary: 'fg',
  outline: 'fg',
  ghost: 'fg',
  danger: 'primary-fg',
  onInk: 'ink',
  outlineOnInk: 'ink-fg',
};
const textTone = { 'primary-fg': 'on-primary', primary: 'primary', fg: 'fg', ink: 'fg', 'ink-fg': 'fg' } as const;
const textClass: Partial<Record<IconTone, string>> = { ink: 'text-ink', 'ink-fg': 'text-ink-fg' };
const sizes: Record<Size, string> = {
  sm: 'h-9 px-4 gap-1.5',
  md: 'h-11 px-5 gap-2',
  lg: 'px-6 gap-2',
};

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: Size;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  /** Stretch to the width of the parent. */
  block?: boolean;
  className?: string;
  testID?: string;
}

/**
 * Buttons with firm 14 dp corners: primary for the one next step, tonal for
 * strong second actions, secondary or outline for the rest, ghost in toolbars.
 * Chips and filters stay round, so a button never reads as a filter.
 */
export function Button({ label, onPress, variant = 'primary', size = 'md', icon, loading, disabled, block, className, testID }: ButtonProps) {
  const { c } = useTheme();
  const tone = ink[variant];
  // The danger button's text is white in both themes.
  const danger = variant === 'danger';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      hitSlop={size === 'sm' ? 6 : 2}
      className={cn('flex-row items-center justify-center', size === 'sm' ? 'rounded-[10px]' : 'rounded-md', box[variant], sizes[size], block ? 'self-stretch' : 'self-start', className)}
      style={size === 'lg' ? { height: 52 } : undefined}
    >
      {loading ? (
        <ActivityIndicator size="small" color={danger ? '#fff' : c(tone)} />
      ) : icon ? (
        <View>{danger ? <Icon icon={icon} size={18} tone="primary-fg" /> : <Icon icon={icon} size={18} tone={tone} />}</View>
      ) : null}
      <Text
        variant="label"
        weight="semibold"
        tone={textTone[tone as keyof typeof textTone]}
        className={cn(size === 'lg' ? 'text-body' : 'text-sm', danger && 'text-white', textClass[tone])}
        numberOfLines={1}
        // With large system text a long label like "Record payment" shrinks a
        // little instead of being cut.
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export interface IconButtonProps {
  icon: LucideIcon;
  label: string;
  onPress?: () => void;
  variant?: 'ghost' | 'tonal' | 'secondary' | 'primary';
  size?: number;
  tone?: IconTone;
  testID?: string;
}

/** A round 48 dp touch target holding one icon. The label is read out by TalkBack. */
export function IconButton({ icon, label, onPress, variant = 'ghost', size = 40, tone, testID }: IconButtonProps) {
  const bg = variant === 'ghost' ? '' : variant === 'tonal' ? 'bg-primary-soft' : variant === 'primary' ? 'bg-primary' : 'bg-muted';
  const t: IconTone = tone ?? (variant === 'tonal' ? 'primary' : variant === 'primary' ? 'primary-fg' : 'fg');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      hitSlop={(48 - size) / 2}
      className={cn('items-center justify-center rounded-full', bg)}
      style={{ width: size, height: size }}
    >
      <Icon icon={icon} size={Math.round(size * 0.55)} tone={t} />
    </Pressable>
  );
}
