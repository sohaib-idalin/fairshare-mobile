import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Tag } from 'lucide-react-native';
import { Sheet } from '@/ui/Sheet';
import { TextField } from '@/ui/TextField';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { MAX_CATEGORY_LABEL, allCategories } from '@/domain/categories';

/** A sheet to name a new category. It opens as soon as it mounts. */
export function NewCategorySheet({ onClose, onSave, initial = '' }: { onClose: () => void; onSave: (label: string) => Promise<void>; initial?: string }) {
  const sheet = useRef<BottomSheetModal>(null);
  const [label, setLabel] = useState(initial);
  useEffect(() => {
    sheet.current?.present();
  }, []);
  const trimmed = label.trim();
  const taken = allCategories().some((c) => c.label.toLowerCase() === trimmed.toLowerCase());
  const error = trimmed && taken ? 'A category with this name exists' : undefined;
  return (
    <Sheet ref={sheet} title="New category" onDismiss={onClose}>
      <View className="gap-4 pb-2">
        <TextField
          inSheet
          autoFocus
          label="Name"
          value={label}
          onChangeText={setLabel}
          maxLength={MAX_CATEGORY_LABEL}
          error={error}
          hint="It shows in the category list on every expense and payment."
          testID="category-name"
        />
        <View className="flex-row items-center gap-2 rounded-md bg-muted/60 px-3 py-2.5">
          <Icon icon={Tag} size={16} tone="muted-fg" />
          <Text variant="caption" tone="muted" className="flex-1">
            Built-in categories can&apos;t be removed, so they aren&apos;t listed here.
          </Text>
        </View>
        <Button
          label="Add category"
          block
          disabled={!trimmed || taken}
          testID="category-save"
          onPress={async () => {
            await onSave(trimmed);
            sheet.current?.dismiss();
          }}
        />
      </View>
    </Sheet>
  );
}
