import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { ChevronRight, type LucideIcon } from "lucide-react-native";
import { ListGroup } from "@/ui/Card";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { Pressable } from "@/ui/Pressable";
import { Badge } from "@/ui/Controls";

/** Rows for settings-style screens: a titled group, a setting, and a row that opens a screen. */
/** Tells the settings page where each section sits, so search can jump to it. */
export const SectionLayout = createContext<
  ((title: string, y: number) => void) | null
>(null);

export function Section({
  title,
  danger,
  children,
}: {
  title: string;
  danger?: boolean;
  children: ReactNode;
}) {
  const report = useContext(SectionLayout);
  return (
    <View
      className="mt-7"
      onLayout={
        report ? (e) => report(title, e.nativeEvent.layout.y) : undefined
      }
    >
      <Text
        variant="label"
        weight="semibold"
        tone={danger ? "debt" : "primary"}
        className="mb-2 px-1"
        accessibilityRole="header"
      >
        {title}
      </Text>
      <ListGroup>{children}</ListGroup>
    </View>
  );
}

/** A setting with its control on the right, or under the label with `stack`. */
export function Row({
  icon,
  label,
  hint,
  stack,
  children,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  stack?: boolean;
  children: ReactNode;
}) {
  // Stacked, the head sits in a column: flex-1 there would grow its height
  // from zero, and Android sometimes laid it out at zero after the page came
  // back into view, so the label and hint vanished above the control.
  const head = (
    <View className={stack ? "flex-row items-center gap-3" : "min-w-0 flex-1 flex-row items-center gap-3"}>
      <Icon icon={icon} size={19} tone="muted-fg" />
      <View className="min-w-0 flex-1">
        <Text weight="medium">{label}</Text>
        {hint ? (
          <Text variant="caption" tone="muted" className="mt-0.5">
            {hint}
          </Text>
        ) : null}
      </View>
    </View>
  );
  if (stack) {
    return (
      <View className="gap-3 px-4 py-3.5">
        {head}
        <View className="pl-8">{children}</View>
      </View>
    );
  }
  return (
    <View className="min-h-16 flex-row items-center gap-3 px-4 py-3">
      {head}
      {children}
    </View>
  );
}

export function NavRow({
  icon,
  label,
  hint,
  badge,
  danger,
  disabled,
  busy,
  onPress,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  badge?: string | undefined;
  danger?: boolean;
  disabled?: boolean;
  busy?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      className="min-h-16 flex-row items-center gap-3 px-4 py-3"
    >
      <Icon icon={icon} size={19} tone={danger ? "debt" : "muted-fg"} />
      <View className="min-w-0 flex-1">
        <Text weight="medium" tone={danger ? "debt" : "fg"}>
          {busy ? `${label}…` : label}
        </Text>
        {hint ? (
          <Text variant="caption" tone="muted" className="mt-0.5">
            {hint}
          </Text>
        ) : null}
      </View>
      {badge ? <Badge label={badge} tone="muted" /> : null}
      <Icon icon={ChevronRight} size={18} tone="muted-fg" />
    </Pressable>
  );
}
