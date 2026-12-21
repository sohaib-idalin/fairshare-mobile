import { View } from 'react-native';
import { formatMinor } from '@/domain/money';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { cn } from './cn';

/**
 * The tally: what's outstanding as one bar, owed to you from the left, what
 * you owe from the right, meeting where the two weigh the same. A settled
 * balance is a calm, even bar. `onInk` draws it on the ledger slab.
 */
export function BalanceMeter({ owed, owe, onInk = false }: { owed: number; owe: number; onInk?: boolean }) {
  const total = owed + owe;
  const pct = total === 0 ? 0 : (owed / total) * 100;
  return (
    <View
      className={cn('h-2 w-full flex-row gap-[3px] overflow-hidden rounded-full', onInk ? 'bg-ink-fg/10' : 'bg-muted')}
      accessibilityRole="image"
      accessibilityLabel={total === 0 ? 'Settled up, nothing outstanding' : `${Math.round(pct)} percent of what's outstanding is owed to you`}
    >
      {total === 0 ? null : (
        <>
          {pct > 0 ? <View className={cn('h-full rounded-full', onInk ? 'bg-ink-credit' : 'bg-credit')} style={{ flex: pct }} /> : null}
          {pct < 100 ? <View className={cn('h-full rounded-full', onInk ? 'bg-ink-debt' : 'bg-debt')} style={{ flex: 100 - pct }} /> : null}
        </>
      )}
    </View>
  );
}

function joined(map: Record<string, number>): string {
  const e = Object.entries(map).filter(([, v]) => v !== 0);
  return e.length ? e.map(([c, v]) => formatMinor(Math.abs(v), c, undefined, { signDisplay: 'never' })).join(' + ') : 'Nothing';
}

/** One signed amount on the slab, in the light credit or debt colour. */
function SlabAmount({ minor, currency, big }: { minor: number; currency: string; big?: boolean }) {
  const abs = formatMinor(Math.abs(minor), currency, undefined, { signDisplay: 'never' });
  const sign = minor < 0 ? '−' : minor > 0 ? '+' : '';
  return (
    <Text
      variant={big ? 'display' : 'caption'}
      weight={big ? 'extrabold' : 'semibold'}
      tabular
      numberOfLines={1}
      adjustsFontSizeToFit
      className={cn('shrink', minor > 0 ? 'text-ink-credit' : minor < 0 ? 'text-ink-debt' : 'text-ink-muted')}
    >
      {sign}
      {abs}
    </Text>
  );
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

/**
 * The home screen's one bold element: the ledger slab. Where you stand overall
 * in large figures, the tally bar under it, and the two sides at its ends.
 */
export function BalanceCard({ net, owed, owe, converted, meter, onPressOwed, onPressOwe }: BalanceCardProps) {
  const entries = Object.entries(net).filter(([, v]) => v !== 0);
  const total = converted?.minor ?? entries[0]?.[1] ?? 0;
  const verdict = entries.length === 0 ? 'Nobody owes anything' : total > 0 ? 'More is owed to you than you owe' : total < 0 ? 'You owe more than you’re owed' : 'Even overall';
  return (
    <View className="overflow-hidden rounded-xl bg-ink px-5 pb-3 pt-5" accessibilityLabel="Overall balance">
      <Text variant="label" weight="medium" className="text-ink-muted">
        Overall balance
      </Text>
      {entries.length === 0 ? (
        <Text variant="headline" weight="extrabold" className="mt-1 text-ink-fg">
          All settled up
        </Text>
      ) : converted ? (
        <View className="mt-1">
          <View className="max-w-full flex-row items-baseline gap-1.5">
            {converted.approx ? (
              <Text variant="title-lg" weight="medium" className="text-ink-muted">
                ≈
              </Text>
            ) : null}
            <SlabAmount minor={converted.minor} currency={converted.currency} big />
          </View>
          <View className="mt-1 flex-row flex-wrap gap-x-3">
            {entries.map(([c, v]) => (
              <SlabAmount key={c} minor={v} currency={c} />
            ))}
          </View>
        </View>
      ) : (
        <View className="mt-1">
          {entries.map(([c, v]) => (
            <SlabAmount key={c} minor={v} currency={c} big />
          ))}
        </View>
      )}
      <Text variant="label" weight="normal" className="mb-4 mt-1 text-ink-muted">
        {verdict}
      </Text>
      <BalanceMeter owed={meter.owed} owe={meter.owe} onInk />
      <View className="mt-1 flex-row justify-between">
        <Pressable onPress={onPressOwed} accessibilityRole="button" accessibilityLabel={`Owed to you: ${joined(owed)}`} hitSlop={8} className="min-w-0 flex-1 py-2 pr-2">
          <Text variant="caption" className="text-ink-muted">
            Owed to you
          </Text>
          <Text variant="title" weight="bold" tabular numberOfLines={1} adjustsFontSizeToFit className={cn(Object.values(owed).some((v) => v !== 0) ? 'text-ink-credit' : 'text-ink-muted')}>
            {joined(owed)}
          </Text>
        </Pressable>
        <Pressable onPress={onPressOwe} accessibilityRole="button" accessibilityLabel={`You owe: ${joined(owe)}`} hitSlop={8} className="min-w-0 flex-1 items-end py-2 pl-2">
          <Text variant="caption" className="text-ink-muted">
            You owe
          </Text>
          <Text variant="title" weight="bold" tabular numberOfLines={1} adjustsFontSizeToFit className={cn('text-right', Object.values(owe).some((v) => v !== 0) ? 'text-ink-debt' : 'text-ink-muted')}>
            {joined(owe)}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
