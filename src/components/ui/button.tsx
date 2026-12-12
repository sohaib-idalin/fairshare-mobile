import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Button as PaperButton } from 'react-native-paper';
import { View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { cn } from '@/lib/cn';
import { useTheme } from '@/theme/theme';

/*
 * Paper variant: a Material You button. Children stay as on the NativeWind
 * version (an icon element and a Text), so screens don't change: the icon is
 * re-coloured by Paper and the Text becomes the label.
 */
export type ButtonVariant = 'primary' | 'tonal' | 'secondary' | 'outline' | 'ghost' | 'danger';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  variant?: ButtonVariant | null;
  size?: 'sm' | 'md' | 'lg' | 'icon' | null;
  className?: string;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

function split(children: ReactNode): { icon: ReactElement<{ color?: string; size?: number }> | null; label: string } {
  let icon: ReactElement<{ color?: string; size?: number }> | null = null;
  let label = '';
  Children.forEach(children, (ch) => {
    if (typeof ch === 'string' || typeof ch === 'number') label += String(ch);
    else if (isValidElement(ch)) {
      const inner = (ch.props as { children?: unknown }).children;
      if (typeof inner === 'string' || typeof inner === 'number') label += String(inner);
      else if (Array.isArray(inner) && inner.every((x) => typeof x === 'string' || typeof x === 'number')) label += inner.join('');
      else icon = ch as ReactElement<{ color?: string; size?: number }>;
    }
  });
  return { icon, label };
}

const MODE = {
  primary: 'contained',
  tonal: 'contained-tonal',
  secondary: 'outlined',
  outline: 'outlined',
  ghost: 'text',
  danger: 'contained',
} as const;

export function Button({ variant, size, className, loading, disabled, children, onPress, onLongPress, accessibilityHint, accessibilityLabel, style }: ButtonProps) {
  const { c } = useTheme();
  const v = variant ?? 'primary';
  const { icon, label } = split(children);
  const button = (
    <PaperButton
      mode={MODE[v]}
      compact={size === 'sm'}
      loading={!!loading}
      disabled={!!disabled || !!loading}
      {...(onPress ? { onPress: (e) => onPress(e) } : {})}
      {...(onLongPress ? { onLongPress: (e) => onLongPress(e) } : {})}
      {...(accessibilityHint ? { accessibilityHint } : {})}
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
      {...(v === 'danger' ? { buttonColor: c.debt, textColor: '#ffffff' } : {})}
      {...(v === 'secondary' || v === 'ghost' || v === 'outline' ? { textColor: v === 'ghost' ? c.fg : c.primary } : {})}
      {...(icon ? { icon: ({ color, size: s }: { color: string; size: number }) => cloneElement(icon!, { color, size: s }) } : {})}
      style={style}
      contentStyle={{ height: size === 'lg' ? 48 : size === 'sm' ? 36 : 44, paddingHorizontal: size === 'sm' ? 4 : 8 }}
      labelStyle={{ fontFamily: 'Inter_600SemiBold', fontSize: 14, letterSpacing: 0.1, marginVertical: 0 }}
    >
      {label}
    </PaperButton>
  );
  // Paper parts don't read NativeWind classes, so layout classes go on a wrapper.
  return className ? <View className={cn(className)}>{button}</View> : button;
}
