import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { Activity, Home, Settings, Users, UsersRound } from '@/ui/Icon';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS: Record<string, typeof Home> = { index: Home, friends: Users, groups: UsersRound, activity: Activity, settings: Settings };
const LABELS: Record<string, string> = { index: 'Home', friends: 'Friends', groups: 'Groups', activity: 'Activity', settings: 'Settings' };

function TabItem({ name, focused, onPress }: { name: string; focused: boolean; onPress: () => void }) {
  const { c, reduceMotion } = useTheme();
  const Icon = ICONS[name] ?? Home;
  const pill = useAnimatedStyle(() => ({
    opacity: reduceMotion ? (focused ? 1 : 0) : withSpring(focused ? 1 : 0),
    transform: [{ scaleX: reduceMotion ? 1 : withSpring(focused ? 1 : 0.4, { damping: 14, stiffness: 220 }) }],
  }));
  const icon = useAnimatedStyle(() => ({ transform: [{ translateY: reduceMotion ? 0 : withSpring(focused ? -1 : 0) }] }));
  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={LABELS[name] ?? name}
      onPress={onPress}
      scaleTo={0.9}
      style={styles.item}
    >
      <View style={styles.iconWrap}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.primarySoft, borderRadius: radius.pill }, pill]} />
        <Animated.View style={icon}>
          <Icon size={22} color={focused ? c.primary : c.mutedFg} strokeWidth={focused ? 2.4 : 2} />
        </Animated.View>
      </View>
      <Text variant="caption" style={{ color: focused ? c.fg : c.mutedFg, fontSize: 11 }}>
        {LABELS[name] ?? name}
      </Text>
    </PressableScale>
  );
}

function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10), borderTopColor: c.border }]}>
      <BlurView intensity={40} tint={scheme === 'dark' ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.surface, opacity: 0.88 }]} />
      <View style={styles.row} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          return (
            <TabItem
              key={route.key}
              name={route.name}
              focused={focused}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'fade' }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="friends" />
      <Tabs.Screen name="groups" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', paddingTop: 8, maxWidth: 640, width: '100%', alignSelf: 'center' },
  item: { flex: 1, alignItems: 'center', gap: 3 },
  iconWrap: { width: 60, height: 32, alignItems: 'center', justifyContent: 'center' },
});
