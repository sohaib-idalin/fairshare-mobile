import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

/**
 * An empty state, as on the web app: the icon inside soft concentric rings,
 * a title, a line of help and an action.
 */
export function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <View className="items-center justify-center px-6 py-14">
      <View className="mb-6 h-32 w-32 items-center justify-center rounded-full bg-primary/5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View className="h-24 w-24 items-center justify-center rounded-full bg-primary/10">
          <View className="h-16 w-16 items-center justify-center rounded-[22px] bg-primary-soft">{icon}</View>
        </View>
      </View>
      <Text accessibilityRole="header" className="text-center text-title-lg font-bold">
        {title}
      </Text>
      {body ? <Text className="mt-2 max-w-sm text-center text-sm leading-[22px] text-muted-fg">{body}</Text> : null}
      {action ? <View className="mt-6">{action}</View> : null}
    </View>
  );
}
