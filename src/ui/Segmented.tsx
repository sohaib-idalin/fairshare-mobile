import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** A row of choices with a pill that slides to the picked one. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: SegmentOption<T>[]; value: T; onChange: (v: T) => void; label: string }) {
  const { c, reduceMotion } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const seg = options.length ? width / options.length : 0;
  const pill = useAnimatedStyle(() => ({
    width: seg,
    transform: [{ translateX: reduceMotion ? index * seg : withTiming(index * seg, { duration: 200, easing: Easing.bezier(0.2, 0, 0, 1) }) }],
  }));
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width - 8)}
      style={[styles.track, { backgroundColor: c.muted }]}
    >
      {width > 0 ? <Animated.View style={[styles.pill, { backgroundColor: c.surface, shadowColor: c.shadow }, pill]} /> : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={styles.item}
            scaleTo={0.95}
          >
            <Text variant="label" tone={on ? 'default' : 'muted'} numberOfLines={1}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.pill, padding: 4, minHeight: 44 },
  pill: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: radius.pill, shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
