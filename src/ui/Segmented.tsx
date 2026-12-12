import { SegmentedButtons } from 'react-native-paper';
import { View } from 'react-native';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** Paper variant: Material You segmented buttons. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: SegmentOption<T>[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      <SegmentedButtons
        value={value}
        onValueChange={(v) => onChange(v as T)}
        buttons={options.map((o) => ({
          value: o.value,
          label: o.label,
          accessibilityLabel: o.label,
          labelStyle: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
          style: { minWidth: 0 },
        }))}
      />
    </View>
  );
}
