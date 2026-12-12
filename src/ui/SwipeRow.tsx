import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, Extrapolation } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { Trash2 } from './Icon';
import { haptic } from './haptics';

const THRESHOLD = 110;

/** Swipe left to delete, with the bin growing as you pull. */
export function SwipeRow({ children, onDelete }: { children: ReactNode; onDelete: () => void }) {
  const { c } = useTheme();
  const x = useSharedValue(0);
  const armed = useSharedValue(false);
  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onUpdate: (e) => {
      'worklet';
      x.set(Math.min(0, e.translationX));
      const over = x.get() < -THRESHOLD;
      if (over !== armed.get()) {
        armed.set(over);
        runOnJS(haptic.light)();
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (x.get() < -THRESHOLD || e.velocityX < -1200) {
        x.set(withTiming(-800, { duration: 180 }, () => runOnJS(onDelete)()));
      } else {
        x.set(withSpring(0, { damping: 18, stiffness: 220 }));
      }
      armed.set(false);
    },
  });
  const front = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const bin = useAnimatedStyle(() => ({
    opacity: interpolate(-x.get(), [10, 60], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(-x.get(), [40, THRESHOLD, THRESHOLD + 30], [0.6, 1, 1.2], Extrapolation.CLAMP) }],
  }));
  return (
    <View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.debtSoft, borderRadius: radius.lg, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 24 }]}>
        <Animated.View style={bin}>
          <Trash2 size={22} color={c.debt} />
        </Animated.View>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View style={front}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}
