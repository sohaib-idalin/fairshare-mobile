import { View, type TextInputProps } from 'react-native';
import { HelperText, TextInput as PaperInput } from 'react-native-paper';
import { useTheme } from '@/theme/theme';
import { font } from '@/theme/tokens';
import { Text } from './Text';
import { evaluateToMinor, tryEvaluate } from '@/domain/calculator';
import { formatMinor } from '@/domain/money';
import { getCurrency } from '@/domain/currency';

export interface FieldProps extends TextInputProps {
  label: string;
  error?: string | null | undefined;
  hint?: string | undefined;
}

/** Paper variant: an outlined Material You text field with a floating label. */
export function Field({ label, error, hint, style, ...rest }: FieldProps) {
  const { c } = useTheme();
  return (
    <View>
      <PaperInput
        mode="outlined"
        label={label}
        accessibilityLabel={label}
        error={!!error}
        outlineColor={c.border}
        outlineStyle={{ borderRadius: 12 }}
        style={[{ backgroundColor: c.surface, fontFamily: font.regular, fontSize: 16 }, style] as never}
        {...(rest as object)}
      />
      {error ? (
        <HelperText type="error" visible accessibilityLiveRegion="polite">
          {error}
        </HelperText>
      ) : hint ? (
        <HelperText type="info" visible>
          {hint}
        </HelperText>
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
    <View>
      <PaperInput
        mode="outlined"
        label={label}
        accessibilityLabel={label.includes(symbol) ? label : `${label} in ${symbol}`}
        value={value}
        onChangeText={onChangeText}
        keyboardType="numbers-and-punctuation"
        placeholder="0.00"
        autoFocus={autoFocus ?? false}
        error={!!error}
        outlineColor={c.border}
        outlineStyle={{ borderRadius: 12 }}
        right={<PaperInput.Affix text={symbol} textStyle={{ fontFamily: font.semibold, color: c.mutedFg }} />}
        style={{ backgroundColor: c.surface, fontFamily: font.bold, fontSize: 28, minHeight: 68 }}
      />
      {error ? (
        <HelperText type="error" visible accessibilityLiveRegion="polite">
          {error}
        </HelperText>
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

