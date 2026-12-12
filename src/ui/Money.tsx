import { View } from 'react-native';
import { formatMinor } from '@/domain/money';
import { Text, type TextProps, type TextTone } from './Text';

export type MoneyTone = 'signed' | 'plain';

/**
 * An amount in its currency. `signed` colours it by sign: positive is green
 * (owed to you), negative red (you owe), zero muted. A real minus sign, never
 * a hyphen.
 */
export function Money({
  minor,
  currency,
  tone = 'plain',
  showPlus,
  color = 'fg',
  ...text
}: { minor: number; currency: string; tone?: MoneyTone; showPlus?: boolean; color?: TextTone } & Omit<TextProps, 'tone' | 'children'>) {
  const abs = formatMinor(Math.abs(minor), currency, undefined, { signDisplay: 'never' });
  const prefix = tone === 'signed' && minor < 0 ? '−' : tone === 'signed' && minor > 0 && showPlus ? '+' : '';
  const t: TextTone = tone !== 'signed' ? color : minor > 0 ? 'credit' : minor < 0 ? 'debt' : 'muted';
  return (
    <Text tabular {...text} tone={t} numberOfLines={1} adjustsFontSizeToFit>
      {prefix}
      {abs}
    </Text>
  );
}

/** A balance kept per currency, one line each, or "Settled up". Positive = owed to you. */
export function BalanceLines({
  map,
  emptyLabel = 'Settled up',
  variant = 'title',
  align = 'right',
}: {
  map: Record<string, number>;
  emptyLabel?: string;
  variant?: TextProps['variant'];
  align?: 'left' | 'right';
}) {
  const entries = Object.entries(map).filter(([, v]) => v !== 0);
  if (entries.length === 0)
    return (
      <Text variant="label" tone="muted" weight="normal">
        {emptyLabel}
      </Text>
    );
  return (
    <View className={align === 'right' ? 'items-end' : 'items-start'}>
      {entries.map(([cur, v]) => (
        <Money key={cur} minor={v} currency={cur} tone="signed" variant={variant ?? 'title'} />
      ))}
    </View>
  );
}
