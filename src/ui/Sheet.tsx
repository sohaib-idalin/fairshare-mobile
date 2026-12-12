import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ReduceMotion } from 'react-native-reanimated';
import {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetModal,
  BottomSheetScrollView,
  useBottomSheetSpringConfigs,
  type BottomSheetBackdropProps,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Text } from './Text';
import { PressableScale } from './PressableScale';
import { X } from './Icon';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Sticks to the bottom, above the keyboard (usually the main button). */
  footer?: ReactNode;
}

/**
 * A bottom sheet (built on @gorhom/bottom-sheet): sizes itself to its content,
 * rides above the keyboard, and closes with a drag down, a tap outside or the
 * Android back button. Sheets opened from a sheet stack on top of it.
 */
export function Sheet({ visible, onClose, title, children, footer }: SheetProps) {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const ref = useRef<BottomSheetModal>(null);
  // Whether the parent still wants the sheet open. A dismiss that happens
  // while this is true came from the person (drag, backdrop, back button).
  const wanted = useRef(visible);
  const [footerH, setFooterH] = useState(0);

  useEffect(() => {
    wanted.current = visible;
    if (visible) ref.current?.present();
    else ref.current?.dismiss();
  }, [visible]);

  // Android back closes the sheet on top (later listeners run first).
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const spring = useBottomSheetSpringConfigs({
    damping: 24,
    stiffness: 240,
    mass: 0.9,
    overshootClamping: false,
    reduceMotion: reduceMotion ? ReduceMotion.Always : ReduceMotion.System,
  });

  const backdrop = useCallback(
    (p: BottomSheetBackdropProps) => <BottomSheetBackdrop {...p} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" opacity={0.5} />,
    [],
  );

  const handle = useCallback(
    () => (
      <View style={styles.head}>
        <View style={[styles.grabber, { backgroundColor: c.border }]} />
        <View style={styles.titleRow}>
          <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }} numberOfLines={2}>
            {title}
          </Text>
          <PressableScale onPress={onClose} accessibilityLabel="Close" hitSlop={6} style={[styles.close, { backgroundColor: c.muted }]}>
            <X size={18} color={c.mutedFg} />
          </PressableScale>
        </View>
      </View>
    ),
    [c.border, c.muted, c.mutedFg, title, onClose],
  );

  const renderFooter = useCallback(
    (p: BottomSheetFooterProps) => (
      <BottomSheetFooter {...p}>
        <View
          onLayout={(e) => setFooterH(e.nativeEvent.layout.height)}
          style={{
            paddingHorizontal: space.lg,
            paddingTop: space.sm,
            paddingBottom: insets.bottom + space.md,
            backgroundColor: c.surface,
            borderTopColor: c.border,
            borderTopWidth: StyleSheet.hairlineWidth,
          }}
        >
          {footer}
        </View>
      </BottomSheetFooter>
    ),
    [footer, insets.bottom, c.surface, c.border],
  );

  return (
    <BottomSheetModal
      ref={ref}
      onDismiss={() => {
        if (wanted.current) onClose();
      }}
      enableDynamicSizing
      maxDynamicContentSize={Math.round(height * 0.92) - insets.top}
      topInset={insets.top}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      animationConfigs={spring}
      backdropComponent={backdrop}
      handleComponent={handle}
      {...(footer ? { footerComponent: renderFooter } : {})}
      backgroundStyle={{ backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }}
      style={styles.sheet}
    >
      <BottomSheetScrollView
        accessibilityViewIsModal
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: (footer ? footerH : insets.bottom) + space.md, gap: space.md }}
      >
        {children}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: { maxWidth: 640, width: '100%', alignSelf: 'center' },
  head: { paddingTop: 8, paddingHorizontal: space.lg, paddingBottom: space.md },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
