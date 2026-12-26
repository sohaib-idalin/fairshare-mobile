import { useCallback, useEffect, type ReactNode, type Ref } from "react";
import type { ScrollViewInstance } from "react-native";
import { RefreshControl, View } from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useFocusEffect, useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EASE_EMPHASIZED, PAGE_IN_MS } from "./motion";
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
  // The app draws edge to edge. Inside the tabs the tab bar already sits above
  // Android's navigation buttons; anywhere else the last row would end up
  // under them, so the page adds that height itself.
  const insets = useSafeAreaInsets();
  const inTabs = useSegments()[0] === "(tabs)";
  const bottom = bottomSpace + (inTabs ? 0 : insets.bottom);
  console.log("FSRENDER", testID ?? "page", inTabs ? "tabs" : "out", Date.now());
  useEffect(() => { console.log("FSSEG", testID ?? "page", inTabs, bottom, Date.now()); }, [inTabs, bottom, testID]);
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
      style={[{ flex: 1 }, pageIn]}
      testID={testID}
      onScroll={onScroll}
      onContentSizeChange={(w, h) => console.log("FSSIZE", testID ?? "page", Math.round(h), Date.now())}
      onLayout={(e) => console.log("FSVIEW", testID ?? "page", Math.round(e.nativeEvent.layout.height), Date.now())}
      scrollEventThrottle={16}
      className="flex-1 bg-bg"
      contentContainerStyle={{
        paddingBottom: bottom,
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
