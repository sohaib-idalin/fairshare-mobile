import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, cancelAnimation } from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';

/** A soft pulsing block that stands in for content while it loads. */
export function Bone({ width = '100%', height = 14, round = 6 }: { width?: DimensionValue; height?: number; round?: number }) {
  const { c, reduceMotion } = useTheme();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (reduceMotion) return;
    o.set(withRepeat(withTiming(1, { duration: 750 }), -1, true));
    return () => cancelAnimation(o);
  }, [o, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View style={[{ width, height, borderRadius: round, backgroundColor: c.muted }, style]} />;
}

/** Placeholder rows shaped like the real list rows. */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  const { c } = useTheme();
  return (
    <View accessible accessibilityLabel="Loading" style={{ gap: space.sm }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}>
          <Bone width={44} height={44} round={22} />
          <View style={{ flex: 1, gap: 8 }}>
            <Bone width="55%" />
            <Bone width="35%" height={11} />
          </View>
          <Bone width={60} />
        </View>
      ))}
    </View>
  );
}
