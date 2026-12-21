import { View } from 'react-native';
import { formatMinor, resolveLocale, roundToWhole } from '@/domain/money';
import { useSettings } from '@/features/settings/store';
import { convertMapTo } from '@/domain/rates';
import { getCurrency } from '@/domain/currency';
import { Text, type TextProps, type TextTone } from './Text';
import { cn } from './cn';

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
  round = false,
  ...text
}: { minor: number; currency: string; tone?: MoneyTone; showPlus?: boolean; color?: TextTone; round?: boolean } & Omit<TextProps, 'tone' | 'children'>) {
  if (round) minor = roundToWhole(minor, currency);
  const abs = formatMinor(Math.abs(minor), currency, undefined, { signDisplay: 'never', whole: round });
  const prefix = tone === 'signed' && minor < 0 ? '−' : tone === 'signed' && minor > 0 && showPlus ? '+' : '';
  const t: TextTone = tone !== 'signed' ? color : minor > 0 ? 'credit' : minor < 0 ? 'debt' : 'muted';
  return (
    // `shrink` lets a long figure give way inside a row, so the font shrinks to
    // fit instead of the amount pushing the name off the card.
    <Text tabular {...text} className={cn('shrink', text.className)} tone={t} numberOfLines={1} adjustsFontSizeToFit>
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
  onInk = false,
}: {
  map: Record<string, number>;
  emptyLabel?: string;
  variant?: TextProps['variant'];
  align?: 'left' | 'right';
  /** Light credit and debt colours, for the dark ledger slab. */
  onInk?: boolean;
}) {
  const round = useSettings((st) => st.roundBalances);
  const entries = Object.entries(map).filter(([, v]) => v !== 0);
  if (entries.length === 0)
    return (
      <Text variant="label" tone="muted" weight="normal" className={onInk ? 'text-ink-muted' : ''}>
        {emptyLabel}
      </Text>
    );
  return (
    <View className={align === 'right' ? 'items-end' : 'items-start'}>
      {entries.map(([cur, v]) => (
        <Money key={cur} minor={v} currency={cur} tone="signed" round={round} variant={variant ?? 'title'} className={onInk ? (v > 0 ? 'text-ink-credit' : 'text-ink-debt') : ''} />
      ))}
    </View>
  );
}

/**
 * A net total. With one currency (or conversion off) it shows the originals;
 * otherwise the total converted to the default currency, marked ≈, with the
 * originals small underneath.
 */
export function NetTotal({
  map,
  defaultCurrency,
  rates,
  convert = true,
  variant = 'title-lg',
  emptyLabel = 'Settled up',
  align = 'right',
}: {
  map: Record<string, number>;
  defaultCurrency: string;
  rates: Record<string, string>;
  convert?: boolean;
  variant?: TextProps['variant'];
  emptyLabel?: string;
  align?: 'left' | 'right';
}) {
  const round = useSettings((st) => st.roundBalances);
  const entries = Object.entries(map).filter(([, v]) => v !== 0);
  const items = align === 'right' ? 'items-end' : 'items-start';
  if (entries.length === 0)
    return (
      <Text variant={variant === 'label' ? 'label' : 'body'} tone="muted" weight="normal">
        {emptyLabel}
      </Text>
    );
  const single = entries.length === 1;
  const only = entries[0]![0];
  if (!convert || (single && only === defaultCurrency)) return <BalanceLines map={map} variant={variant} align={align} />;
  const { total, exact } = convertMapTo(map, defaultCurrency, rates);
  return (
    <View className={items}>
      <View className="max-w-full flex-row items-baseline gap-1">
        {!exact || !single ? (
          <Text variant="label" tone="muted" weight="normal">
            ≈
          </Text>
        ) : null}
        <Money minor={total} currency={defaultCurrency} tone="signed" round={round} variant={variant} />
      </View>
      <View className={`flex-row flex-wrap gap-x-2 ${align === 'right' ? 'justify-end' : ''}`}>
        {entries.map(([cur, v]) => (
          <Money key={cur} minor={v} currency={cur} tone="signed" showPlus round={round} variant="caption" />
        ))}
      </View>
    </View>
  );
}

/** "Sara owes you 120 dirhams", for screen readers. Positive = the subject owes you. */
export function balanceSentence(map: Record<string, number>, subject: string): string {
  const entries = Object.entries(map).filter(([, v]) => v !== 0);
  if (entries.length === 0) return `${subject}: settled up`;
  return entries
    .map(([cur, v]) => {
      const amount = formatMinor(Math.abs(v), cur, undefined, { signDisplay: 'never' });
      return v > 0 ? `${subject} owes you ${amount}` : `You owe ${subject} ${amount}`;
    })
    .join('; ');
}

/** A compact signed number with no symbol, in the default currency: "+80". */
export function compactSigned(map: Record<string, number>, defaultCurrency: string, rates: Record<string, string>): string {
  const { total } = convertMapTo(map, defaultCurrency, rates);
  const exp = getCurrency(defaultCurrency).exponent;
  const val = Math.abs(total) / Math.pow(10, exp);
  const num = new Intl.NumberFormat(resolveLocale(), { minimumFractionDigits: 0, maximumFractionDigits: exp }).format(val);
  return (total < 0 ? '−' : '+') + num;
}
