import { useCallback, type ReactNode, type Ref } from "react";
import type { ScrollViewInstance } from "react-native";
import { RefreshControl, View } from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { useFocusEffect, useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { noteScreenShown } from "@/lib/perf";
import { useTheme } from "./theme/ThemeProvider";
import { cn } from "./cn";
import { addShrink, setAddShrink, SHRINK_STEP, SHRINK_TOP } from "./scrollChrome";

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
  // Timing for the emulator's speed check (see lib/perf.ts).
  const segments = useSegments();
  const screenName = segments.filter((x) => !x.startsWith("(")).join("/") || "home";
  // Pages outside the tabs have no tab bar under them, so the phone's own
  // navigation bar sits over their last row unless the page makes room for it.
  const inTabs = segments[0] === "(tabs)";
  const insets = useSafeAreaInsets();
  useFocusEffect(
    useCallback(() => {
      noteScreenShown(screenName);
    }, [screenName]),
  );
  // No page-in fade: a page shows the moment it's drawn. The 300 ms fade from
  // nothing that used to play on every visit made each page feel slow to open.
  const reduced = useReducedMotion();
  // Each page starts with the full "Add" button.
  useFocusEffect(
    useCallback(() => {
      addShrink.set(0);
    }, []),
  );
  // Scrolling down shrinks the Add button to its icon, scrolling up or
  // reaching the top brings the label back. Small moves are ignored, so a
  // finger resting on the list doesn't make it flicker.
  const anchor = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: (e) => {
      anchor.value = e.contentOffset.y;
    },
    onScroll: (e) => {
      const y = e.contentOffset.y;
      if (y <= SHRINK_TOP) {
        setAddShrink(0, reduced);
        anchor.value = y;
        return;
      }
      const dy = y - anchor.value;
      if (dy > SHRINK_STEP) {
        setAddShrink(1, reduced);
        anchor.value = y;
      } else if (dy < -SHRINK_STEP) {
        setAddShrink(0, reduced);
        anchor.value = y;
      }
    },
  });
  return (
    <Animated.ScrollView
      ref={scrollRef as never}
      style={{ flex: 1 }}
      testID={testID}
      onScroll={onScroll}
      scrollEventThrottle={16}
      className="flex-1 bg-bg"
      contentContainerStyle={{
        paddingBottom: bottomSpace + (inTabs ? 0 : insets.bottom),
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
