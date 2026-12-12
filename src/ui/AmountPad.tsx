import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Big } from 'big.js';
import { Delete } from 'lucide-react-native';
import { tryEvaluate } from '@/domain/calculator';
import { currencyExponent, getCurrency } from '@/domain/currency';
import { formatMinor, isAmountInRange, toDecimalString } from '@/domain/money';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';
import { cn } from './cn';

const KEYS = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '−'],
  ['.', '0', 'del', '+'],
] as const;
const OPS = new Set(['÷', '×', '−', '+']);
const keyId = (k: string) => ({ '÷': 'div', '×': 'mul', '−': 'minus', '+': 'plus', '.': 'dot' })[k] ?? k;

/**
 * The amount, typed on a built-in keypad with an exact calculator, so the
 * phone keyboard never covers the form. Emits null while the amount isn't valid.
 */
export function AmountPad({
  currency,
  initialMinor,
  onChange,
  label = 'Amount',
}: {
  currency: string;
  initialMinor?: number | undefined;
  onChange: (minor: number | null) => void;
  label?: string;
}) {
  const [expr, setExpr] = useState(() => (initialMinor != null && initialMinor > 0 ? toDecimalString(initialMinor, currency) : ''));
  const exp = currencyExponent(currency);
  const { minor, tooLarge } = useMemo(() => {
    const r = tryEvaluate(expr);
    if (!r.ok || !r.value) return { minor: null as number | null, tooLarge: false };
    const m = Number(r.value.times(new Big(10).pow(exp)).round(0, 2).toFixed(0));
    return isAmountInRange(m) ? { minor: m, tooLarge: false } : { minor: null, tooLarge: true };
  }, [expr, exp]);

  useEffect(() => {
    onChange(minor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minor]);

  const isExpression = /[+×÷−*/]/.test(expr);
  const press = (k: string) => {
    if (k === 'del') return setExpr((e) => e.slice(0, -1));
    setExpr((e) => {
      const last = e.slice(-1);
      if (OPS.has(k)) {
        if (!e) return e;
        return OPS.has(last) ? e.slice(0, -1) + k : e + k;
      }
      if (k === '.') {
        const tail = e.split(/[+×÷−]/).pop() ?? '';
        if (exp === 0 || tail.includes('.')) return e;
        return e + (tail === '' ? '0.' : '.');
      }
      // Stop typing past the currency's decimals in the current number.
      const tail = e.split(/[+×÷−]/).pop() ?? '';
      const dot = tail.indexOf('.');
      if (dot >= 0 && tail.length - dot - 1 >= exp) return e;
      if (e.length >= 24) return e;
      return tail === '0' ? e.slice(0, -1) + k : e + k;
    });
  };

  const symbol = getCurrency(currency).symbol ?? currency;
  return (
    <View>
      <Text variant="label" tone="muted" className="mb-1">
        {label}
      </Text>
      <View className="min-h-[76px] justify-center rounded-md bg-input px-4 py-2" accessibilityLabel={`${label}: ${minor != null ? formatMinor(minor, currency) : 'empty'}`} accessibilityLiveRegion="polite">
        <View className="flex-row items-baseline gap-2">
          <Text variant="title-lg" tone="muted">
            {symbol}
          </Text>
          <Text variant="display" tabular numberOfLines={1} adjustsFontSizeToFit className={cn('flex-1', !expr && 'text-muted-fg')} testID="amount-display">
            {expr || '0'}
          </Text>
        </View>
        {isExpression && minor != null ? (
          <Text variant="label" tone="primary" tabular>
            = {formatMinor(minor, currency)}
          </Text>
        ) : tooLarge ? (
          <Text variant="label" tone="debt">
            That amount is too large.
          </Text>
        ) : null}
      </View>
      <View className="mt-2 gap-1.5">
        {KEYS.map((row) => (
          <View key={row.join('')} className="flex-row gap-1.5">
            {row.map((k) => (
              <Pressable
                key={k}
                onPress={() => press(k)}
                onLongPress={k === 'del' ? () => setExpr('') : undefined}
                haptic
                testID={`key-${keyId(k)}`}
                accessibilityRole="button"
                accessibilityLabel={k === 'del' ? 'Delete' : k === '−' ? 'minus' : k === '×' ? 'times' : k === '÷' ? 'divided by' : k === '+' ? 'plus' : k === '.' ? 'decimal point' : k}
                className={cn('h-12 flex-1 items-center justify-center rounded-md', OPS.has(k) ? 'bg-primary-soft' : 'bg-muted')}
              >
                {k === 'del' ? (
                  <Icon icon={Delete} size={22} tone="fg" />
                ) : (
                  <Text variant="title-lg" weight="semibold" tone={OPS.has(k) ? 'primary' : 'fg'}>
                    {k}
                  </Text>
                )}
              </Pressable>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
