import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useTheme } from './theme/ThemeProvider';
import { cn } from './cn';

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
}: {
  children: ReactNode;
  className?: string;
  bottomSpace?: number;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Children (by position) that stay at the top while the rest scrolls, like a tab bar. */
  stickyHeaderIndices?: number[];
  testID?: string;
}) {
  const { c } = useTheme();
  return (
    <ScrollView
      testID={testID}
      className="flex-1 bg-bg"
      contentContainerStyle={{ paddingBottom: bottomSpace, ...(stickyHeaderIndices ? { paddingHorizontal: 16 } : {}) }}
      keyboardShouldPersistTaps="handled"
      {...(stickyHeaderIndices ? { stickyHeaderIndices } : {})}
      {...(onRefresh
        ? { refreshControl: <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c('primary')]} progressBackgroundColor={c('surface')} /> }
        : {})}
    >
      {/* Sticky headers have to be direct children of the scroll view. */}
      {stickyHeaderIndices ? children : <View className={cn('px-4', className)}>{children}</View>}
    </ScrollView>
  );
}
