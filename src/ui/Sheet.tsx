import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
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

// Material's standard timings: in decelerates, out accelerates. No overshoot.
const IN = { duration: 280, easing: Easing.bezier(0.05, 0.7, 0.1, 1) };
const OUT = { duration: 200, easing: Easing.bezier(0.3, 0, 0.8, 0.15) };

/**
 * A bottom sheet on the system Modal: slides up, sizes itself to its content,
 * stays above the keyboard, and closes with a drag down on its top bar, a tap
 * outside or the Android back button. A sheet opened from a sheet goes on top.
 */
export function Sheet({ visible, onClose, title, children, footer }: SheetProps) {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const y = useSharedValue(height);
  const fade = useSharedValue(0);

  // `mounted` follows `visible`, with a delay on close so the sheet can slide away.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      if (reduceMotion) {
        y.set(0);
        fade.set(1);
      } else {
        y.set(height);
        y.set(withTiming(0, IN));
        fade.set(withTiming(1, IN));
      }
    } else if (mounted) {
      const done = () => setMounted(false);
      if (reduceMotion) done();
      else {
        fade.set(withTiming(0, OUT));
        y.set(withTiming(height, OUT, (fin) => fin && runOnJS(done)()));
      }
    }
    // Only the open state drives the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const drag = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate((e) => {
      y.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 900) runOnJS(onClose)();
      else y.set(withTiming(0, IN));
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, backdropStyle]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        </Animated.View>
        <KeyboardAvoidingView behavior="padding" style={styles.bottom} pointerEvents="box-none">
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              { backgroundColor: c.surface, maxHeight: height - insets.top - space.lg, borderColor: c.border },
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={drag}>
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
            </GestureDetector>
            <ScrollView
              style={styles.scroll}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: (footer ? 0 : insets.bottom) + space.md, gap: space.md }}
            >
              {children}
            </ScrollView>
            {footer ? (
              <View
                style={{
                  paddingHorizontal: space.lg,
                  paddingTop: space.sm,
                  paddingBottom: insets.bottom + space.md,
                  borderTopColor: c.border,
                  borderTopWidth: StyleSheet.hairlineWidth,
                }}
              >
                {footer}
              </View>
            ) : null}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bottom: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: Platform.OS === 'web' ? StyleSheet.hairlineWidth : 0,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  head: { paddingTop: 8, paddingHorizontal: space.lg, paddingBottom: space.md },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
