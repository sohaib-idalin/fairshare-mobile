import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, Extrapolation } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { Pencil, Trash2 } from './Icon';
import { haptic } from './haptics';

const THRESHOLD = 110;

/**
 * Swipe left to delete, with the bin growing as you pull. When `onEdit` is
 * given, swiping right opens the editor and the row springs back.
 * `disabled` turns the gestures off (for example while picking several rows).
 */
export function SwipeRow({ children, onDelete, onEdit, disabled }: { children: ReactNode; onDelete: () => void; onEdit?: (() => void) | undefined; disabled?: boolean }) {
  const { c } = useTheme();
  const x = useSharedValue(0);
  const armed = useSharedValue(0);
  const canEdit = !!onEdit;
  const edit = () => onEdit?.();
  const pan = usePanGesture({
    enabled: !disabled,
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onUpdate: (e) => {
      'worklet';
      const next = canEdit ? Math.max(-400, Math.min(160, e.translationX)) : Math.min(0, e.translationX);
      x.set(next);
      const state = next < -THRESHOLD ? -1 : canEdit && next > THRESHOLD * 0.8 ? 1 : 0;
      if (state !== armed.get()) {
        armed.set(state);
        if (state !== 0) runOnJS(haptic.light)();
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (x.get() < -THRESHOLD || e.velocityX < -1200) {
        x.set(withTiming(-800, { duration: 180 }, () => runOnJS(onDelete)()));
      } else if (canEdit && x.get() > THRESHOLD * 0.8) {
        x.set(withSpring(0, { damping: 18, stiffness: 220 }));
        runOnJS(edit)();
      } else {
        x.set(withSpring(0, { damping: 18, stiffness: 220 }));
      }
      armed.set(0);
    },
  });
  const front = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const bin = useAnimatedStyle(() => ({
    opacity: interpolate(-x.get(), [10, 60], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(-x.get(), [40, THRESHOLD, THRESHOLD + 30], [0.6, 1, 1.2], Extrapolation.CLAMP) }],
  }));
  const pen = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [10, 60], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(x.get(), [30, THRESHOLD * 0.8, THRESHOLD], [0.6, 1, 1.15], Extrapolation.CLAMP) }],
  }));
  const back = useAnimatedStyle(() => ({ backgroundColor: x.get() > 0 ? c.primarySoft : c.debtSoft }));
  return (
    <View>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24 }, back]}>
        <Animated.View style={pen}>{canEdit ? <Pencil size={22} color={c.primary} /> : null}</Animated.View>
        <Animated.View style={bin}>
          <Trash2 size={22} color={c.debt} />
        </Animated.View>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={front}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}
