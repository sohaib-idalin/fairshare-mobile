import type { ReactNode, Ref } from "react";
import type { ScrollViewInstance } from "react-native";
import { RefreshControl, ScrollView, View } from "react-native";
import { useTheme } from "./theme/ThemeProvider";
import { cn } from "./cn";

/**
 * A scrolling screen body under a TopBar. Leaves room at the bottom for the
 * Add button so the last row can always be reached.
 */
export function Screen({
  children,
  className,
  bottomSpace = 104,
  onRefresh,
  refreshing = false,
  stickyHeaderIndices,
  testID,
  scrollRef,
}: {
  children: ReactNode;
  className?: string;
  bottomSpace?: number;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Children (by position) that stay at the top while the rest scrolls, like a tab bar. */
  stickyHeaderIndices?: number[];
  testID?: string;
  /** To scroll the screen from code, like jumping to a section. */
  scrollRef?: Ref<ScrollViewInstance>;
}) {
  const { c } = useTheme();
  return (
    <ScrollView
      ref={scrollRef}
      testID={testID}
      className="flex-1 bg-bg"
      contentContainerStyle={{
        paddingBottom: bottomSpace,
        ...(stickyHeaderIndices ? { paddingHorizontal: 16 } : {}),
      }}
      keyboardShouldPersistTaps="handled"
      {...(stickyHeaderIndices ? { stickyHeaderIndices } : {})}
      {...(onRefresh
        ? {
            refreshControl: (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[c("primary")]}
                progressBackgroundColor={c("surface")}
              />
            ),
          }
        : {})}
    >
      {/* Sticky headers have to be direct children of the scroll view. */}
      {stickyHeaderIndices ? (
        children
      ) : (
        <View className={cn("px-4", className)}>{children}</View>
      )}
    </ScrollView>
  );
}
