import { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';

const COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4', '#a855f7'];

function Piece({ i, run, width, height }: { i: number; run: number; width: number; height: number }) {
  const t = useSharedValue(0);
  const seed = useMemo(() => {
    const r = (n: number) => {
      const x = Math.sin((i + 1) * 9301 + n * 49297 + run * 233) * 10000;
      return x - Math.floor(x);
    };
    return { x: r(1) * width, drift: (r(2) - 0.5) * 160, spin: (r(3) - 0.5) * 900, delay: r(4) * 180, size: 6 + r(5) * 6, color: COLORS[i % COLORS.length]! };
  }, [i, run, width]);
  useEffect(() => {
    t.set(0);
    t.set(withDelay(seed.delay, withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) })));
  }, [run, seed.delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.get() === 0 ? 0 : 1 - Math.max(0, t.get() - 0.7) / 0.3,
    transform: [
      { translateX: seed.x + seed.drift * t.get() },
      { translateY: -40 + (height * 0.75) * t.get() },
      { rotate: `${seed.spin * t.get()}deg` },
    ],
  }));
  return <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: seed.size, height: seed.size * 1.6, borderRadius: 2, backgroundColor: seed.color }, style]} />;
}

/** A short burst of confetti when something is settled. Change `run` to fire again. */
export function Confetti({ run }: { run: number }) {
  const { reduceMotion } = useTheme();
  const { width, height } = useWindowDimensions();
  if (!run || reduceMotion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: 36 }, (_, i) => (
        <Piece key={`${run}-${i}`} i={i} run={run} width={width} height={height} />
      ))}
    </View>
  );
}
