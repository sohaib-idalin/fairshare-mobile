import { useMemo, useRef } from 'react';
import { View } from 'react-native';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { ChevronDown } from 'lucide-react-native';
import { allCategories, getCategory } from '@/domain/categories';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';
import { PickerSheet } from './PickerSheet';
import { categoryIcon } from './categoryIcons';

/** A field for the category, opening a list with each category's icon. */
export function CategorySelect({ value, onChange, allowClear, label = 'Category' }: { value: string; onChange: (key: string) => void; allowClear?: boolean; label?: string }) {
  const sheet = useRef<BottomSheetModal>(null);
  const items = useMemo(() => {
    const list = allCategories().map((c) => ({
      value: c.key,
      label: c.label,
      leading: (
        <View className="h-9 w-9 items-center justify-center rounded-full bg-muted">
          <Icon icon={categoryIcon(c.key)} size={18} tone="muted-fg" />
        </View>
      ),
    }));
    return allowClear ? [{ value: '', label: 'No category' }, ...list] : list;
  }, [allowClear]);
  const cat = value ? getCategory(value) : null;
  return (
    <View>
      <Text variant="label" tone="muted" className="mb-1.5">
        {label}
      </Text>
      <Pressable
        onPress={() => sheet.current?.present()}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${cat?.label ?? 'none'}`}
        testID="category-select"
        className="min-h-12 flex-row items-center gap-2.5 rounded-md border border-border bg-input px-3.5"
      >
        {cat ? <Icon icon={categoryIcon(cat.key)} size={18} tone="muted-fg" /> : null}
        <Text variant="body" tone={cat ? 'fg' : 'muted'} className="flex-1" numberOfLines={1}>
          {cat?.label ?? 'Optional'}
        </Text>
        <Icon icon={ChevronDown} size={18} tone="muted-fg" />
      </Pressable>
      <PickerSheet
        ref={sheet}
        title={label}
        items={items}
        value={value}
        searchPlaceholder="Search categories"
        onPick={(k) => {
          onChange(k);
          sheet.current?.dismiss();
        }}
      />
    </View>
  );
}
