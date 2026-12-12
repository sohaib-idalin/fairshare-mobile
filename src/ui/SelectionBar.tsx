import type { ReactNode } from 'react';
import { View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './Button';
import { Text } from './Text';

/** Replaces the top bar while rows are selected: close, the count, and actions. */
export function SelectionBar({ count, onCancel, actions }: { count: number; onCancel: () => void; actions: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="bg-primary-soft px-2" style={{ paddingTop: insets.top }}>
      <View className="h-14 flex-row items-center gap-1">
        <IconButton icon={X} label="Cancel selection" onPress={onCancel} />
        <Text variant="title" className="flex-1" accessibilityLiveRegion="polite">
          {count} selected
        </Text>
        <View className="flex-row items-center">{actions}</View>
      </View>
    </View>
  );
}
