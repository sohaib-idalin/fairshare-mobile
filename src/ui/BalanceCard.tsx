import { View } from 'react-native';
import { formatMinor } from '@/domain/money';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Money } from './Money';
import { ValueSwap } from './ValueSwap';

/**
 * Both halves of what's outstanding as one bar: green is owed to you, red is
 * what you owe. A settled balance is a calm full-width bar, not an empty row.
 */
export function BalanceMeter({ owed, owe }: { owed: number; owe: number }) {
  const total = owed + owe;
  const pct = total === 0 ? 0 : (owed / total) * 100;
  return (
    <View
      className="h-1.5 w-full flex-row overflow-hidden rounded-full bg-muted"
      accessibilityRole="image"
      accessibilityLabel={total === 0 ? 'Settled up, nothing outstanding' : `${Math.round(pct)} percent of what's outstanding is owed to you`}
    >
      {total === 0 ? (
        <View className="h-full w-full bg-credit/35" />
      ) : (
        <>
          <View className="h-full bg-credit" style={{ width: `${pct}%` }} />
          <View className="h-full bg-debt" style={{ width: `${100 - pct}%` }} />
        </>
      )}
    </View>
  );
}

function joined(map: Record<string, number>): string {
  const e = Object.entries(map).filter(([, v]) => v !== 0);
  return e.length ? e.map(([c, v]) => formatMinor(Math.abs(v), c, undefined, { signDisplay: 'never' })).join(' · ') : '';
}

export interface BalanceCardProps {
  /** Net per currency, positive = owed to you. */
  net: Record<string, number>;
  owed: Record<string, number>;
  owe: Record<string, number>;
  /** The net converted to the default currency, when there is more than one currency. */
  converted?: { minor: number; currency: string; approx: boolean } | undefined;
  /** owed and owe converted to one currency, for the bar's proportions. */
  meter: { owed: number; owe: number };
  onPressOwed?: () => void;
  onPressOwe?: () => void;
}

/** The home screen's one bold element: the overall balance. */
export function BalanceCard({ net, owed, owe, converted, meter, onPressOwed, onPressOwe }: BalanceCardProps) {
  const entries = Object.entries(net).filter(([, v]) => v !== 0);
  const owedText = joined(owed);
  const oweText = joined(owe);
  return (
    <View className="overflow-hidden rounded-xl border border-primary/15 bg-primary-soft/40 p-5" accessibilityLabel="Overall balance">
      <Text variant="label" weight="semibold" tone="primary">
        Overall balance
      </Text>
      <ValueSwap value={JSON.stringify([net, converted?.minor])}>
      {entries.length === 0 ? (
        <Text variant="headline" weight="extrabold" tone="muted" className="mt-1">
          All settled up
        </Text>
      ) : converted ? (
        <View className="mt-1">
          <View className="max-w-full flex-row items-baseline gap-1">
            {converted.approx ? (
              <Text variant="title" tone="muted" weight="normal">
                ≈
              </Text>
            ) : null}
            <Money minor={converted.minor} currency={converted.currency} tone="signed" showPlus variant="display" />
          </View>
          <View className="mt-1 flex-row flex-wrap gap-x-3">
            {entries.map(([c, v]) => (
              <Money key={c} minor={v} currency={c} tone="signed" showPlus variant="caption" />
            ))}
          </View>
        </View>
      ) : (
        <View className="mt-1">
          {entries.map(([c, v]) => (
            <Money key={c} minor={v} currency={c} tone="signed" showPlus variant="display" />
          ))}
        </View>
      )}
      </ValueSwap>
      <View className="mt-4">
        <BalanceMeter owed={meter.owed} owe={meter.owe} />
      </View>
      <View className="mt-3 flex-row gap-2">
        <Pressable onPress={onPressOwed} accessibilityRole="button" className="min-w-0 flex-1 rounded-lg bg-surface/70 p-3">
          <Text variant="label" tone="muted">
            Owed to you
          </Text>
          <Text variant="title" weight="bold" tone={owedText ? 'credit' : 'muted'} tabular numberOfLines={1} adjustsFontSizeToFit className="mt-0.5">
            {owedText || 'Nothing'}
          </Text>
        </Pressable>
        <Pressable onPress={onPressOwe} accessibilityRole="button" className="min-w-0 flex-1 rounded-lg bg-surface/70 p-3">
          <Text variant="label" tone="muted">
            You owe
          </Text>
          <Text variant="title" weight="bold" tone={oweText ? 'debt' : 'muted'} tabular numberOfLines={1} adjustsFontSizeToFit className="mt-0.5">
            {oweText || 'Nothing'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
