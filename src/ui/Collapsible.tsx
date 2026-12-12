import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';

/** A section that starts closed, such as archived items. */
export function Collapsible({ title, count, children, testID }: { title: string; count: number; children: ReactNode; testID?: string }) {
  const [open, setOpen] = useState(false);
  if (count === 0) return null;
  return (
    <View className="mt-6">
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={testID} className="min-h-12 flex-row items-center gap-2">
        <Icon icon={open ? ChevronDown : ChevronRight} size={18} tone="muted-fg" />
        <Text variant="label" weight="semibold" tone="muted">
          {title} ({count})
        </Text>
      </Pressable>
      {open ? <View className="gap-2">{children}</View> : null}
    </View>
  );
}
