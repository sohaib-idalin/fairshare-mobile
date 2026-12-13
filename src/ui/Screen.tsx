import { useCallback, type ReactNode, type Ref } from "react";
import type { ScrollViewInstance } from "react-native";
import { RefreshControl, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useFocusEffect } from "expo-router";
import { EASE_EMPHASIZED, PAGE_IN_MS } from "./motion";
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
  followFocus = false,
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
  /**
   * Scroll to whatever takes focus, for pages whose own text fields sit low
   * down. Off by default: when a sheet's text field closed, Android handed
   * focus back into the page, and the page jumped to it by itself.
   */
  followFocus?: boolean;
}) {
  const { c } = useTheme();
  // The web app's page-in, played each time the page comes into view (a tab
  // switch or opening it), and reset on leaving so it never flashes.
  const reduced = useReducedMotion();
  const enter = useSharedValue(reduced ? 1 : 0);
  useFocusEffect(
    useCallback(() => {
      if (reduced) return;
      enter.set(
        withTiming(1, { duration: PAGE_IN_MS, easing: EASE_EMPHASIZED }),
      );
      return () => enter.set(0);
    }, [enter, reduced]),
  );
  const pageIn = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [
      { translateY: (1 - enter.value) * 10 },
      { scale: 0.994 + enter.value * 0.006 },
    ],
  }));
  return (
    <Animated.ScrollView
      ref={scrollRef as never}
      style={pageIn}
      testID={testID}
      className="flex-1 bg-bg"
      contentContainerStyle={{
        paddingBottom: bottomSpace,
        ...(stickyHeaderIndices ? { paddingHorizontal: 16 } : {}),
      }}
      keyboardShouldPersistTaps="handled"
      scrollsChildToFocus={followFocus}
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
    </Animated.ScrollView>
  );
}
