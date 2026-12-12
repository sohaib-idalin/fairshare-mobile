import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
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
 * A bottom sheet: slides up on a spring, the backdrop fades in, and it can be
 * dragged down (or tapped outside, or Android back) to close.
 */
export function Sheet({ visible, onClose, title, children, footer }: SheetProps) {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const y = useSharedValue(height);
  const fade = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      y.set(height);
      fade.set(withTiming(1, { duration: 220 }));
      y.set(reduceMotion ? withTiming(0, { duration: 1 }) : withSpring(0, { damping: 22, stiffness: 220, mass: 0.9 }));
    } else {
      fade.set(withTiming(0, { duration: 200 }));
      y.set(
        withTiming(height, { duration: 220, easing: Easing.in(Easing.cubic) }, (done) => {
          if (done) runOnJS(setMounted)(false);
        }),
      );
    }
  }, [visible, height, reduceMotion, y, fade]);

  const pan = usePanGesture({
    activeOffsetY: 8,
    failOffsetX: [-20, 20],
    onUpdate: (e) => {
      'worklet';
      y.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.translationY > 120 || e.velocityY > 900) runOnJS(onClose)();
      else y.set(withSpring(0, { damping: 20, stiffness: 260 }));
    },
  });

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));

  if (!mounted) return null;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent onRequestClose={onClose} animationType="none">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, backdropStyle]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        </Animated.View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.wrap} pointerEvents="box-none">
          <Animated.View
            accessibilityViewIsModal
            style={[styles.panel, { backgroundColor: c.surface, maxHeight: height * 0.92, paddingBottom: insets.bottom + space.md }, panelStyle]}
          >
            <GestureDetector gesture={pan}>
              <View style={styles.head}>
                <View style={[styles.grabber, { backgroundColor: c.border }]} />
                <View style={styles.titleRow}>
                  <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
                    {title}
                  </Text>
                  <PressableScale onPress={onClose} accessibilityLabel="Close" style={[styles.close, { backgroundColor: c.muted }]}>
                    <X size={18} color={c.mutedFg} />
                  </PressableScale>
                </View>
              </View>
            </GestureDetector>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md }}>
              {children}
            </ScrollView>
            {footer ? <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm }}>{footer}</View> : null}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  panel: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, width: '100%', maxWidth: 640, alignSelf: 'center' },
  head: { paddingTop: 8, paddingHorizontal: space.lg, paddingBottom: space.md },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
