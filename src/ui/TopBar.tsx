import type { ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './Button';
import { Text } from './Text';

/**
 * The top app bar: a back arrow on pushed screens, the title, and up to three
 * actions. Large titles on tab screens, small ones on pushed screens.
 */
export function TopBar({ title, subtitle, back, actions, large }: { title: string; subtitle?: string; back?: boolean; actions?: ReactNode; large?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="bg-bg px-2" style={{ paddingTop: insets.top }}>
      <View className="h-14 flex-row items-center gap-1">
        {back ? <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} /> : <View className="w-2" />}
        <View className="min-w-0 flex-1">
          {!large ? (
            <Text variant="title" numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
        </View>
        <View className="flex-row items-center">{actions}</View>
      </View>
      {large ? (
        <View className="px-3 pb-2">
          {subtitle ? (
            <Text variant="label" tone="muted" weight="normal">
              {subtitle}
            </Text>
          ) : null}
          <Text variant="headline" accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
