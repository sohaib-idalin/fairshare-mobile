import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, interpolate, Extrapolation } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { ArrowLeft } from './Icon';
import { AppLogo } from '@/features/AndroidApp';

const AScroll = Animated.createAnimatedComponent(ScrollView);

/**
 * A page: big title that shrinks into a small one in the top bar as you
 * scroll, optional back button and right-side actions, content below.
 */
export function Screen({
  title,
  subtitle,
  eyebrow,
  brand,
  back,
  right,
  children,
  tabPadding = true,
  onRefresh,
}: {
  title: string;
  subtitle?: string | undefined;
  /** Small line above the title (the date, a section name). */
  eyebrow?: string | undefined;
  /** Show the FairShare logo and name in the top bar (the home page). */
  brand?: boolean;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
  tabPadding?: boolean;
  onRefresh?: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
  });
  const smallTitle = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [30, 60], [0, 1], Extrapolation.CLAMP) }));
  const bigTitle = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [0, 50], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.get(), [-100, 0, 60], [20, 0, -12], Extrapolation.CLAMP) }],
  }));
  const bar = useAnimatedStyle(() => ({ borderBottomColor: y.get() > 60 ? c.border : 'transparent' }));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.View style={[{ paddingTop: insets.top, backgroundColor: c.bg, borderBottomWidth: 1, zIndex: 2 }, bar]}>
        <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, gap: space.xs }}>
          {back ? (
            <PressableScale
              accessibilityLabel="Back"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <ArrowLeft size={22} color={c.fg} />
            </PressableScale>
          ) : (
            <View style={{ width: space.sm }} />
          )}
          {brand ? (
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <AppLogo size={30} />
              <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 18, letterSpacing: -0.3 }}>FairShare</Text>
            </View>
          ) : (
            <Animated.View style={[{ flex: 1 }, smallTitle]}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {title}
              </Text>
            </Animated.View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingRight: space.sm }}>{right}</View>
        </View>
      </Animated.View>
      <AScroll
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={false} onRefresh={onRefresh} tintColor={c.primary} /> : undefined}
        contentContainerStyle={{
          paddingHorizontal: space.lg,
          paddingBottom: insets.bottom + (tabPadding ? 150 : space.xl),
          gap: space.md,
          width: '100%',
          maxWidth: 760,
          alignSelf: 'center',
        }}
      >
        <Animated.View style={[{ paddingTop: space.xs, paddingBottom: space.sm }, bigTitle]}>
          {eyebrow ? (
            <Text tone="muted" style={{ fontFamily: 'Inter_500Medium', fontSize: 14, lineHeight: 20, marginBottom: 2 }}>
              {eyebrow}
            </Text>
          ) : null}
          <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: 'Inter_800ExtraBold', fontSize: 28, lineHeight: 34, letterSpacing: -0.7 }}>
            {title}
          </Text>
          {subtitle ? (
            <Text tone="muted" style={{ marginTop: 4, fontSize: 14, lineHeight: 20 }}>
              {subtitle}
            </Text>
          ) : null}
        </Animated.View>
        {children}
      </AScroll>
    </View>
  );
}

/** A small round icon button for the top bar. */
export function IconButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <PressableScale accessibilityLabel={label} onPress={onPress} hitSlop={4} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {children}
    </PressableScale>
  );
}

/** A heading over a list section, as on the web app. */
export function SectionLabel({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm, minHeight: 36, paddingHorizontal: 4 }}>
      <Text accessibilityRole="header" style={{ flex: 1, fontFamily: 'Inter_600SemiBold', fontSize: 15, lineHeight: 20 }}>
        {children}
      </Text>
      {right}
    </View>
  );
}
