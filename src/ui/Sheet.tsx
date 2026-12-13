import { forwardRef, useCallback, type ReactNode } from "react";
import { View } from "react-native";
import { useSheetBack } from "./useSheetBack";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { useTheme } from "./theme/ThemeProvider";

export type SheetRef = BottomSheetModal;

/**
 * A bottom sheet for forms and pickers. It sizes to its content, slides up in
 * about 300 ms, closes with the back button, a swipe down or a tap outside.
 */
export const Sheet = forwardRef<
  BottomSheetModal,
  { title?: string; children: ReactNode; onDismiss?: () => void }
>(function Sheet({ title, children, onDismiss }, ref) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { inner, onChange, onHidden } = useSheetBack(ref);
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
      enableDynamicSizing
      // A sheet opened over another (a picker over its form) stacks on top.
      // "switch", the default, hides the form and can dismiss it for good.
      stackBehavior="push"
      // A tall form stops below the status bar instead of running under it.
      topInset={insets.top}
      onChange={onChange}
      backdropComponent={backdrop}
      onDismiss={() => {
        onHidden();
        onDismiss?.();
      }}
      // The app draws edge to edge, so Android doesn't shrink the window for the
      // keyboard; the sheet lifts itself by the keyboard's height instead.
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      backgroundStyle={{ backgroundColor: c("surface"), borderRadius: 28 }}
      handleIndicatorStyle={{ backgroundColor: c("muted-fg", 0.4), width: 36 }}
    >
      <BottomSheetScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="px-5">
          {title ? (
            <Text
              variant="title-lg"
              accessibilityRole="header"
              className="mb-4"
            >
              {title}
            </Text>
          ) : null}
          {children}
        </View>
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
});
