import { useMemo, useRef } from 'react';
import { View } from 'react-native';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { ChevronDown } from 'lucide-react-native';
import { allCurrencies, getCurrency } from '@/domain/currency';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';
import { PickerSheet } from './PickerSheet';

/** A field showing the chosen currency; tapping it opens the searchable currency list. */
export function CurrencySelect({
  value,
  onChange,
  label,
  recent = [],
  testID,
}: {
  value: string;
  onChange: (code: string) => void;
  label?: string;
  recent?: string[];
  testID?: string;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const items = useMemo(() => {
    const all = allCurrencies();
    const first = recent.filter((r) => all.some((a) => a.code === r));
    const rest = all.filter((a) => !first.includes(a.code));
    return [...first.map((code) => getCurrency(code)), ...rest].map((m) => ({
      value: m.code,
      label: m.code,
      sub: m.name,
    }));
  }, [recent]);
  const meta = getCurrency(value);
  return (
    <View>
      {label ? (
        <Text variant="label" tone="muted" className="mb-1.5">
          {label}
        </Text>
      ) : null}
      <Pressable
        testID={testID}
        onPress={() => sheet.current?.present()}
        accessibilityRole="button"
        accessibilityLabel={`${label ?? 'Currency'}: ${meta.name}`}
        className="min-h-12 flex-row items-center gap-2 rounded-md border border-border bg-input px-3.5"
      >
        <Text variant="body" weight="semibold">
          {meta.code}
        </Text>
        <Text variant="body" tone="muted" className="flex-1" numberOfLines={1}>
          {meta.name}
        </Text>
        <Icon icon={ChevronDown} size={18} tone="muted-fg" />
      </Pressable>
      <PickerSheet
        ref={sheet}
        title="Currency"
        items={items}
        value={value}
        searchPlaceholder="Search currencies"
        onPick={(code) => {
          onChange(code);
          sheet.current?.dismiss();
        }}
      />
    </View>
  );
}
