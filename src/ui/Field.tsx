import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/theme';
import { font, radius } from '@/theme/tokens';
import { Text } from './Text';
import { evaluateToMinor, tryEvaluate } from '@/domain/calculator';
import { formatMinor } from '@/domain/money';
import { getCurrency } from '@/domain/currency';

export interface FieldProps extends TextInputProps {
  label: string;
  error?: string | null | undefined;
  hint?: string | undefined;
}

/** A labelled text field; the label is the field's accessible name. */
export function Field({ label, error, hint, style, onFocus, onBlur, ...rest }: FieldProps) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.mutedFg}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          { backgroundColor: c.input, color: c.fg, borderColor: error ? c.debt : focused ? c.ring : 'transparent' },
          style,
        ]}
      />
      {error ? (
        <Text variant="caption" tone="debt" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * An amount field with the inline calculator: "40 + 8 × 3" shows "= 64.00"
 * underneath, with exact decimal maths (never floats). Reports minor units.
 */
export function AmountField({
  label,
  currency,
  value,
  onChangeText,
  error,
  autoFocus,
}: {
  label: string;
  currency: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string | null | undefined;
  autoFocus?: boolean;
}) {
  const { c } = useTheme();
  const result = value.trim() ? tryEvaluate(value) : null;
  const isExpression = /[+\-*/×÷()%]/.test(value.replace(/^-/, ''));
  const preview = result && result.ok && isExpression ? `= ${formatMinor(evaluateToMinor(value, currency), currency)}` : null;
  const symbol = getCurrency(currency).code;
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <View style={[styles.amountWrap, { backgroundColor: c.input, borderColor: error ? c.debt : 'transparent' }]}>
        <TextInput
          accessibilityLabel={label.includes(symbol) ? label : `${label} in ${symbol}`}
          value={value}
          onChangeText={onChangeText}
          keyboardType="numbers-and-punctuation"
          placeholder="0.00"
          placeholderTextColor={c.mutedFg}
          autoFocus={autoFocus ?? false}
          style={[styles.amount, { color: c.fg }]}
        />
        <Text variant="bodyStrong" tone="muted">
          {symbol}
        </Text>
      </View>
      {error ? (
        <Text variant="caption" tone="debt" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : preview ? (
        <Text variant="caption" tone="primary">
          {preview}
        </Text>
      ) : result && !result.ok && isExpression ? (
        <Text variant="caption" tone="muted">
          {result.error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 50, borderRadius: radius.md, paddingHorizontal: 14, fontFamily: font.regular, fontSize: 16, borderWidth: 2 },
  amountWrap: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, paddingHorizontal: 16, borderWidth: 2, minHeight: 64 },
  amount: { flex: 1, minWidth: 0, width: '100%', fontFamily: font.bold, fontSize: 28, paddingVertical: 8 },
});
