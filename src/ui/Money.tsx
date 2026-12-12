import { useEffect, useRef, useState } from 'react';
import { View, type StyleProp, type TextStyle } from 'react-native';
import { formatMinor } from '@/domain/money';
import { getCurrency } from '@/domain/currency';
import type { CurrencyMap } from '@/domain/balance';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { Text, type TextVariant } from './Text';

/** Round a minor amount to whole major units when "round balances" is on. */
function maybeRound(minor: number, currency: string, round: boolean): number {
  if (!round) return minor;
  const factor = Math.pow(10, getCurrency(currency).exponent);
  return Math.round(minor / factor) * factor;
}

export function formatSigned(minor: number, currency: string, showPlus = false): string {
  const text = formatMinor(Math.abs(minor), currency, undefined, { signDisplay: 'never' });
  return (minor < 0 ? '−' : minor > 0 && showPlus ? '+' : '') + text;
}

/** One amount. `signed` colours it: green is owed to you, red is what you owe. */
export function Amount({
  minor,
  currency,
  signed,
  showPlus,
  variant = 'bodyStrong',
  style,
}: {
  minor: number;
  currency: string;
  signed?: boolean;
  showPlus?: boolean;
  variant?: TextVariant;
  style?: StyleProp<TextStyle>;
}) {
  const round = useSettings((s) => s.roundBalances);
  const v = maybeRound(minor, currency, round);
  const tone = !signed ? 'default' : v > 0 ? 'credit' : v < 0 ? 'debt' : 'muted';
  return (
    <Text variant={variant} tone={tone} style={[{ fontVariant: ['tabular-nums'] }, style]}>
      {signed ? formatSigned(v, currency, showPlus) : formatMinor(v, currency)}
    </Text>
  );
}

/** A per-currency balance, one line each. Empty means settled. */
export function BalanceLines({
  map,
  variant = 'bodyStrong',
  align = 'right',
  emptyLabel = 'Settled up',
}: {
  map: CurrencyMap;
  variant?: TextVariant;
  align?: 'left' | 'right';
  emptyLabel?: string;
}) {
  const entries = Object.entries(map).filter(([, v]) => v !== 0);
  if (entries.length === 0) {
    return (
      <Text variant="label" tone="muted" style={{ textAlign: align }}>
        {emptyLabel}
      </Text>
    );
  }
  return (
    <View style={{ alignItems: align === 'right' ? 'flex-end' : 'flex-start', gap: 2 }}>
      {entries.map(([cur, v]) => (
        <Amount key={cur} minor={v} currency={cur} signed variant={variant} />
      ))}
    </View>
  );
}

/** Rolls a number toward its target over ~600 ms, easing out. */
export function useCountUp(target: number): number {
  const { reduceMotion } = useTheme();
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start0 = from.current;
    if (start0 === target || reduceMotion) {
      setValue(target);
      from.current = target;
      return;
    }
    const duration = 600;
    const t0 = Date.now();
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(Math.round(start0 + (target - start0) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    const settle = setTimeout(() => {
      setValue(target);
      from.current = target;
    }, duration + 150);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
    };
  }, [target, reduceMotion]);
  return value;
}

/** A big amount that counts up to its value whenever it changes. */
export function CountUpAmount({ minor, currency, variant = 'display', signed = true }: { minor: number; currency: string; variant?: TextVariant; signed?: boolean }) {
  const v = useCountUp(minor);
  return <Amount minor={v} currency={currency} signed={signed} variant={variant} />;
}
