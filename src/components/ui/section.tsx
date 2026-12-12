import { Pressable, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/theme/theme';
import { Text } from './text';

/** A section title with an optional text action on the right ("See all"). */
export function SectionHeading({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  const { c } = useTheme();
  return (
    <View className="mb-2 min-h-10 flex-row items-center justify-between px-1">
      <Text accessibilityRole="header" className="text-[15px] font-semibold">
        {title}
      </Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          hitSlop={8}
          className="-mr-2 flex-row items-center gap-0.5 rounded-full px-3 py-1.5 active:bg-primary-soft/50"
        >
          <Text className="text-sm font-medium text-primary">{action.label}</Text>
          <ChevronRight size={15} color={c.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}
