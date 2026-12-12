import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Tabs } from "expo-router";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import { useTheme } from "@/theme/theme";
import { radius } from "@/theme/tokens";
import { PressableScale } from "@/ui/PressableScale";
import { Text as AppText } from "@/ui/Text";
import { Text } from "@/components/ui/text";
import { useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  Home,
  Plus,
  Receipt,
  Settings,
  UserPlus,
  UserRound,
  UsersRound,
} from "@/ui/Icon";
import { haptic } from "@/ui/haptics";
import { sfx } from "@/ui/sound";
import { useQuickAdd } from "@/features/quickadd";
import { db } from "@/data/db";
import { useLiveQuery } from "@/data/useData";
import { useSettings } from "@/state/settings";

type TabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

const EASE = { duration: 220, easing: Easing.bezier(0.2, 0, 0, 1) };

const ICONS: Record<string, typeof Home> = {
  index: Home,
  friends: UserRound,
  groups: UsersRound,
  activity: Activity,
  settings: Settings,
};
const LABELS: Record<string, string> = {
  index: "Home",
  friends: "Friends",
  groups: "Groups",
  activity: "Activity",
  settings: "Settings",
};

/** How many activity entries arrived since the Activity tab was last open. */
function useUnreadActivity(): number {
  const seen = useSettings((s) => s.activitySeenAt);
  const count = useLiveQuery(
    async () => (await db.activity.toArray()).filter((a) => a.ts > seen).length,
    [seen],
  );
  return count ?? 0;
}

function TabItem({
  name,
  focused,
  onPress,
  badge = 0,
}: {
  name: string;
  focused: boolean;
  onPress: () => void;
  badge?: number;
}) {
  const { c, reduceMotion } = useTheme();
  const Icon = ICONS[name] ?? Home;
  const pill = useAnimatedStyle(() => ({
    opacity: reduceMotion ? (focused ? 1 : 0) : withTiming(focused ? 1 : 0, EASE),
    transform: [
      {
        scaleX: reduceMotion ? 1 : withTiming(focused ? 1 : 0.6, EASE),
      },
    ],
  }));
  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={
        badge ? `${LABELS[name] ?? name}, ${badge} new` : (LABELS[name] ?? name)
      }
      onPress={onPress}
      style={styles.item}
    >
      <View style={styles.iconWrap}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: c.primarySoft, borderRadius: radius.pill },
            pill,
          ]}
        />
        <View>
          <Icon
            size={22}
            color={focused ? c.primary : c.mutedFg}
            strokeWidth={focused ? 2.4 : 2}
          />
        </View>
        {badge > 0 ? (
          <View
            style={[
              styles.badge,
              { backgroundColor: c.debt, borderColor: c.surface },
            ]}
          >
            <AppText
              variant="caption"
              style={{
                color: "#fff",
                fontSize: 10,
                lineHeight: 13,
                fontWeight: "700",
              }}
            >
              {badge > 9 ? "9+" : badge}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText
        variant="caption"
        style={{ color: focused ? c.fg : c.mutedFg, fontSize: 12, fontFamily: focused ? "Inter_600SemiBold" : "Inter_500Medium" }}
      >
        {LABELS[name] ?? name}
      </AppText>
    </PressableScale>
  );
}

/**
 * The "Add" button above the tab bar, as on the web app: a labelled pill that
 * opens the four quick actions stacked above it, over a dimmed page.
 */
function QuickAddFab({ bottom }: { bottom: number }) {
  const { c } = useTheme();
  const quick = useQuickAdd((s) => s.open);
  const [open, setOpen] = useState(false);
  const pick = (flow: Parameters<typeof quick>[0]) => {
    setOpen(false);
    quick(flow);
  };
  const actions = [
    { label: "Add expense", hint: "Split a bill in a group", Icon: Receipt, flow: "pickGroup" as const },
    { label: "Add transaction", hint: "Money between you and a friend", Icon: ArrowLeftRight, flow: "pickFriend" as const },
    { label: "New friend", hint: "Someone to track a balance with", Icon: UserPlus, flow: "newFriend" as const },
    { label: "New group", hint: "A trip, a flat, an event", Icon: UsersRound, flow: "newGroup" as const },
  ];
  return (
    <>
      {open ? (
        <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill} className="z-10">
          <Pressable accessibilityLabel="Close quick add" onPress={() => setOpen(false)} className="flex-1 bg-scrim/50" />
          <View className="absolute right-4 w-[272px] items-stretch gap-2.5" style={{ bottom: bottom + 72 }} accessibilityRole="menu">
            {actions.map((a, i) => (
              <Animated.View key={a.label} entering={FadeInDown.duration(200).delay((actions.length - 1 - i) * 30)}>
                <Pressable
                  accessibilityRole="menuitem"
                  onPress={() => pick(a.flow)}
                  android_ripple={{ color: "rgba(127,127,127,0.12)", foreground: true }}
                  className="min-h-14 flex-row items-center gap-3 overflow-hidden rounded-2xl border border-border/50 bg-elevated py-2 pl-2 pr-5"
                  style={{ elevation: 6, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }}
                >
                  <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-soft">
                    <a.Icon size={19} color={c.primary} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold">{a.label}</Text>
                    <Text className="text-xs text-muted-fg">{a.hint}</Text>
                  </View>
                </Pressable>
              </Animated.View>
            ))}
          </View>
        </Animated.View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? "Close quick add" : "Quick add"}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          if (!open) {
            haptic.light();
            sfx.pop();
          }
          setOpen(!open);
        }}
        android_ripple={{ color: "rgba(255,255,255,0.2)", foreground: true }}
        className={open ? "absolute right-4 z-20 h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-primary" : "absolute right-4 z-20 h-14 flex-row items-center justify-center gap-2 overflow-hidden rounded-[18px] bg-primary px-5"}
        style={{ bottom, elevation: 6, shadowColor: c.primary, shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } }}
      >
        <View style={{ transform: [{ rotate: open ? "45deg" : "0deg" }] }}>
          <Plus size={24} color={c.primaryFg} strokeWidth={2.4} />
        </View>
        {open ? null : <Text className="text-[15px] font-semibold text-primary-fg">Add</Text>}
      </Pressable>
    </>
  );
}

function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useUnreadActivity();
  const current = state.routes[state.index]?.name;
  const showFab = current !== "settings";
  return (
    <>
      {showFab ? (
        <QuickAddFab bottom={Math.max(insets.bottom, 10) + 74} />
      ) : null}
      <View
        style={[
          styles.bar,
          {
            paddingBottom: Math.max(insets.bottom, 10),
            borderTopColor: c.border,
          },
        ]}
      >
        <BlurView
          intensity={40}
          tint={scheme === "dark" ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: c.surface, opacity: 0.88 },
          ]}
        />
        <View style={styles.row} accessibilityRole="tablist">
          {state.routes.map((route, i) => {
            const focused = state.index === i;
            return (
              <TabItem
                key={route.key}
                name={route.name}
                focused={focused}
                badge={route.name === "activity" && !focused ? unread : 0}
                onPress={() => {
                  const event = emitter.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented)
                    navigateToTab(route.key);
                }}
              />
            );
          })}
        </View>
      </View>
    </>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: "fade" }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="friends" />
      <Tabs.Screen name="groups" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    paddingTop: 8,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  item: { flex: 1, alignItems: "center", gap: 3 },
  iconWrap: {
    width: 60,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  fab: {
    position: "absolute",
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    zIndex: 3,
  },
  badge: {
    position: "absolute",
    top: -3,
    right: 8,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
  },
});
