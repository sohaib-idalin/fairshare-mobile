import { ScrollView, View } from "react-native";
import { ArrowDownUp, Check } from "lucide-react-native";
import { Pressable } from "./Pressable";
import { Text } from "./Text";
import { Icon } from "./Icon";
import { cn } from "./cn";

/**
 * The list toolbar from the old web app, shared by Friends and Groups:
 * single-choice filter chips that scroll sideways on the left, and the sort
 * chip pinned on the right so it never scrolls out of reach.
 */

export type ChipOption<T extends string> = { value: T; label: string };

export function FilterChips<T extends string>({
  value,
  onChange,
  options,
  testID,
}: {
  value: T;
  onChange: (v: T) => void;
  options: ChipOption<T>[];
  testID?: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="items-center gap-2 pr-1"
      accessibilityRole="radiogroup"
      testID={testID}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            hitSlop={6}
            haptic
            testID={testID ? `${testID}-${o.value}` : undefined}
            // Both states keep a border so Android never drops the radius.
            className={cn(
              "h-8 flex-row items-center gap-1 rounded-full border px-3",
              on
                ? "border-primary-soft bg-primary-soft"
                : "border-border bg-surface",
            )}
          >
            {on ? <Icon icon={Check} size={14} tone="primary" /> : null}
            <Text
              variant="label"
              weight="medium"
              tone={on ? "primary" : "muted"}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SortChip({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Sort by, currently ${label}`}
      hitSlop={6}
      testID={testID}
      className="h-8 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3"
    >
      <Icon icon={ArrowDownUp} size={14} tone="muted-fg" />
      <Text variant="label" weight="medium">
        {label}
      </Text>
    </Pressable>
  );
}

/** Filters on the left, sort pinned on the right. */
export function ListToolbar({
  children,
  sort,
}: {
  children: React.ReactNode;
  sort?: React.ReactNode;
}) {
  return (
    <View className="mb-1 flex-row items-center gap-2">
      <View className="min-w-0 flex-1">{children}</View>
      {sort}
    </View>
  );
}

/** "3 friends · Select", or "2 selected · Cancel" while picking rows. */
export function SelectToggle({
  active,
  count,
  total,
  unit,
  onToggle,
  testID,
}: {
  active: boolean;
  count: number;
  total: number;
  unit: string;
  onToggle: () => void;
  testID?: string;
}) {
  return (
    <View className="mb-1 min-h-10 flex-row items-center justify-between px-1">
      <Text variant="caption" tone="muted">
        {active
          ? `${count} selected`
          : `${total} ${total === 1 ? unit : `${unit}s`}`}
      </Text>
      <Pressable
        onPress={onToggle}
        hitSlop={10}
        accessibilityRole="button"
        testID={testID}
        className="min-h-9 justify-center px-2"
      >
        <Text variant="caption" weight="semibold" tone="primary">
          {active ? "Cancel" : "Select"}
        </Text>
      </Pressable>
    </View>
  );
}
