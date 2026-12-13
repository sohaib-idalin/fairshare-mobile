import { TextInput, View } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { Search, X } from "lucide-react-native";
import { Icon } from "./Icon";
import { Pressable } from "./Pressable";
import { useTheme } from "./theme/ThemeProvider";

/** A rounded search pill with a clear button once there is text. */
export function SearchField({
  value,
  onChange,
  placeholder,
  testID,
  inSheet,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  testID?: string;
  inSheet?: boolean;
  autoFocus?: boolean;
}) {
  const { c } = useTheme();
  const Input = (
    inSheet ? BottomSheetTextInput : TextInput
  ) as typeof TextInput;
  return (
    <View className="h-12 flex-row items-center gap-2 rounded-full bg-muted px-4">
      <Icon icon={Search} size={18} tone="muted-fg" />
      <Input
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c("muted-fg")}
        autoCorrect={false}
        returnKeyType="search"
        autoFocus={autoFocus}
        accessibilityLabel={placeholder}
        testID={testID}
        className="h-12 flex-1 font-sans text-body text-fg"
        style={{ paddingVertical: 0 }}
      />
      {value ? (
        <Pressable
          onPress={() => onChange("")}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Icon icon={X} size={18} tone="muted-fg" />
        </Pressable>
      ) : null}
    </View>
  );
}
