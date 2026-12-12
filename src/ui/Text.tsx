import { Text as RNText, type TextProps, type TextStyle, type StyleProp } from 'react-native';
import { useTheme } from '@/theme/theme';
import { type as typeScale } from '@/theme/tokens';

export type TextVariant = keyof typeof typeScale;
export type TextTone = 'default' | 'muted' | 'primary' | 'debt' | 'credit' | 'warn' | 'onPrimary';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  center?: boolean;
  style?: StyleProp<TextStyle>;
}

export function Text({ variant = 'body', tone = 'default', center, style, ...rest }: AppTextProps) {
  const { c } = useTheme();
  const color = {
    default: c.fg,
    muted: c.mutedFg,
    primary: c.primary,
    debt: c.debt,
    credit: c.credit,
    warn: c.warn,
    onPrimary: c.primaryFg,
  }[tone];
  return <RNText {...rest} style={[typeScale[variant], { color }, center && { textAlign: 'center' }, style]} />;
}
