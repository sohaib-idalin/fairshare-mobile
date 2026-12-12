import { useState, type ReactNode } from 'react';
import { StyleSheet, Switch, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { useTheme } from '@/theme/theme';
import { font, radius, space } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { Minus, Plus } from './Icon';

/** A small number box that sits at the end of a row (exact amounts, percentages). */
export function InlineNumber({
  value,
  onChangeText,
  prefix,
  suffix,
  width = 104,
  label,
  keyboardType = 'decimal-pad',
}: {
  value: string;
  onChangeText: (v: string) => void;
  prefix?: string;
  suffix?: string;
  width?: number;
  label: string;
  keyboardType?: KeyboardTypeOptions;
}) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.inline, { width, backgroundColor: c.input, borderColor: focused ? c.ring : 'transparent' }]}>
      {prefix ? (
        <Text variant="caption" tone="muted">
          {prefix}
        </Text>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType={keyboardType}
        placeholder="0"
        placeholderTextColor={c.mutedFg}
        selectTextOnFocus
        style={[styles.inlineInput, { color: c.fg }]}
      />
      {suffix ? (
        <Text variant="caption" tone="muted">
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}

/** − 2 + : a whole number that can't go below `min`. */
export function Stepper({ value, onChange, min = 0, label }: { value: number; onChange: (v: number) => void; min?: number; label: string }) {
  const { c } = useTheme();
  const btn = { width: 34, height: 34, borderRadius: 17, backgroundColor: c.muted, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ now: value }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <PressableScale accessibilityLabel={`Less for ${label}`} onPress={() => onChange(Math.max(min, value - 1))} style={btn}>
        <Minus size={16} color={c.fg} />
      </PressableScale>
      <Text variant="bodyStrong" style={{ minWidth: 22, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <PressableScale accessibilityLabel={`More for ${label}`} onPress={() => onChange(value + 1)} style={btn}>
        <Plus size={16} color={c.fg} />
      </PressableScale>
    </View>
  );
}

/** A row with a label, an optional hint and an on/off switch. */
export function SwitchRow({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text>{label}</Text>
        {hint ? (
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={!!disabled}
        trackColor={{ true: c.primary, false: c.border }}
        thumbColor={c.surface}
        // react-native-web paints the thumb teal unless told otherwise.
        {...({ activeThumbColor: '#ffffff' } as object)}
      />
    </View>
  );
}

/** A tappable settings-style row: icon, label, value and a chevron. */
export function LinkRow({
  label,
  hint,
  value,
  icon,
  onPress,
  danger,
}: {
  label: string;
  hint?: string | undefined;
  value?: string | undefined;
  icon?: ReactNode;
  onPress: () => void;
  danger?: boolean;
}) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={value ? `${label}, ${value}` : label} scaleTo={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 48 }}>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={danger ? { color: c.debt } : undefined}>{label}</Text>
        {hint ? (
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text tone="muted" numberOfLines={1} style={{ maxWidth: 160 }}>
          {value}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.sm, paddingHorizontal: 10, minHeight: 40, borderWidth: 2 },
  inlineInput: { flex: 1, textAlign: 'right', fontFamily: font.semibold, fontSize: 15, paddingVertical: 6, minWidth: 0 },
});
