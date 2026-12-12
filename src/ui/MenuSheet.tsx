import { forwardRef } from 'react';
import { View } from 'react-native';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Check, type LucideIcon } from 'lucide-react-native';
import { Sheet } from './Sheet';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';

export interface MenuItem {
  key: string;
  label: string;
  icon?: LucideIcon | undefined;
  tone?: 'fg' | 'debt' | undefined;
  selected?: boolean | undefined;
  disabled?: boolean | undefined;
  hint?: string | undefined;
  onPress: () => void;
}

/** A short list of choices or actions in a sheet that fits its content. */
export const MenuSheet = forwardRef<BottomSheetModal, { title?: string; items: MenuItem[] }>(function MenuSheet({ title, items }, ref) {
  return (
    <Sheet ref={ref} {...(title ? { title } : {})}>
      <View className="-mx-5">
        {items.map((it) => (
          <Pressable
            key={it.key}
            onPress={() => {
              if (ref && typeof ref !== 'function') ref.current?.dismiss();
              it.onPress();
            }}
            disabled={it.disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: !!it.selected, disabled: !!it.disabled }}
            testID={`menu-${it.key}`}
            className="min-h-14 flex-row items-center gap-4 px-5 py-3"
          >
            {it.icon ? <Icon icon={it.icon} size={22} tone={it.tone === 'debt' ? 'debt' : 'muted-fg'} /> : null}
            <View className="flex-1">
              <Text variant="body" weight="medium" tone={it.tone === 'debt' ? 'debt' : 'fg'}>
                {it.label}
              </Text>
              {it.hint ? (
                <Text variant="caption" tone="muted">
                  {it.hint}
                </Text>
              ) : null}
            </View>
            {it.selected ? <Icon icon={Check} size={20} tone="primary" /> : null}
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
});
