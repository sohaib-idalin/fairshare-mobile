import {
  forwardRef,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { View } from "react-native";
import {
  BottomSheetBackdrop,
  BottomSheetFlatList,
  BottomSheetModal,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { Check, Search } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pressable } from "./Pressable";
import { useSheetBack } from "./useSheetBack";
import { Text } from "./Text";
import { Icon } from "./Icon";
import { TextField } from "./TextField";
import { useTheme } from "./theme/ThemeProvider";

export interface PickerItem {
  value: string;
  label: string;
  sub?: string;
  leading?: ReactNode;
}

/**
 * A tall sheet listing choices with a search box, for long lists such as
 * currencies, friends or groups. Picking a row closes the sheet.
 */
export const PickerSheet = forwardRef<
  BottomSheetModal,
  {
    title: string;
    items: PickerItem[];
    value?: string;
    onPick: (value: string) => void;
    searchPlaceholder?: string;
    footer?: ReactNode;
    onDismiss?: () => void;
  }
>(function PickerSheet(
  {
    title,
    items,
    value,
    onPick,
    searchPlaceholder = "Search",
    footer,
    onDismiss,
  },
  ref,
) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const { inner, onChange, onHidden } = useSheetBack(ref);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(needle) ||
        i.sub?.toLowerCase().includes(needle) ||
        i.value.toLowerCase().includes(needle),
    );
  }, [items, q]);
  const backdrop = useCallback(
    (p: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...p}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.45}
        pressBehavior="close"
      />
    ),
    [],
  );
  return (
    <BottomSheetModal
      ref={inner}
      onChange={onChange}
      // Opens over the form that asked for it, which stays put underneath,
      // rather than closing that form and bringing it back afterwards.
      stackBehavior="push"
      snapPoints={["88%"]}
      enableDynamicSizing={false}
      backdropComponent={backdrop}
      onDismiss={() => {
        setQ("");
        onHidden();
        onDismiss?.();
      }}
      keyboardBehavior="extend"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={{ backgroundColor: c("surface"), borderRadius: 28 }}
      handleIndicatorStyle={{ backgroundColor: c("muted-fg", 0.4), width: 36 }}
    >
      <View className="px-5 pb-3">
        <Text variant="title-lg" accessibilityRole="header" className="mb-3">
          {title}
        </Text>
        {items.length > 8 ? (
          <View>
            <View className="absolute left-3.5 top-3.5 z-10">
              <Icon icon={Search} size={18} tone="muted-fg" />
            </View>
            <TextField
              inSheet
              value={q}
              onChangeText={setQ}
              placeholder={searchPlaceholder}
              className=""
              style={{ paddingLeft: 40 }}
              autoCorrect={false}
            />
          </View>
        ) : null}
      </View>
      <BottomSheetFlatList
        data={shown}
        keyExtractor={(i: PickerItem) => i.value}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        {...(footer
          ? { ListFooterComponent: <View className="px-5 pt-2">{footer}</View> }
          : {})}
        ListEmptyComponent={
          <Text tone="muted" className="px-5 py-6 text-center">
            Nothing matches “{q}”.
          </Text>
        }
        renderItem={({ item }: { item: PickerItem }) => {
          const on = item.value === value;
          return (
            <Pressable
              onPress={() => onPick(item.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              testID={`pick-${item.value}`}
              className="min-h-14 flex-row items-center gap-3 px-5 py-2"
            >
              {item.leading}
              <View className="min-w-0 flex-1">
                <Text
                  variant="title"
                  weight={on ? "semibold" : "medium"}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
                {item.sub ? (
                  <Text variant="label" tone="muted" numberOfLines={1}>
                    {item.sub}
                  </Text>
                ) : null}
              </View>
              {on ? <Icon icon={Check} size={20} tone="primary" /> : null}
            </Pressable>
          );
        }}
      />
    </BottomSheetModal>
  );
});
