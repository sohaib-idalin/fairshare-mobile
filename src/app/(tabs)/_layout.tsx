import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomNavigation, FAB } from "react-native-paper";
import { useTheme } from "@/theme/theme";
import { useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  Home,
  Plus,
  Receipt,
  Settings,
  UserPlus,
  Users,
  UsersRound,
  X,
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


const ICONS: Record<string, typeof Home> = {
  index: Home,
  friends: Users,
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

/**
 * Paper variant: the quick add button is a Material You FAB group, with the
 * four quick actions above it over a dimmed page.
 */
function QuickAddFab({ bottom }: { bottom: number }) {
  const { c } = useTheme();
  const quick = useQuickAdd((s) => s.open);
  const [open, setOpen] = useState(false);
  const icon = (I: typeof Home) =>
    function FabIcon({ color, size }: { color: string; size: number }) {
      return <I size={size} color={color} />;
    };
  const actions = [
    { label: "Add expense", Icon: Receipt, flow: "pickGroup" as const },
    { label: "Add transaction", Icon: ArrowLeftRight, flow: "pickFriend" as const },
    { label: "New friend", Icon: UserPlus, flow: "newFriend" as const },
    { label: "New group", Icon: UsersRound, flow: "newGroup" as const },
  ];
  return (
    <FAB.Group
      open={open}
      visible
      label={open ? "" : "Add"}
      icon={open ? icon(X) : icon(Plus)}
      accessibilityLabel={open ? "Close quick add" : "Quick add"}
      color={c.primaryFg}
      fabStyle={{ backgroundColor: c.primary, borderRadius: 16 }}
      style={{ paddingBottom: bottom - 16, paddingRight: 0 }}
      backdropColor={c.scrim}
      onStateChange={({ open: o }) => {
        if (o) {
          haptic.light();
          sfx.pop();
        }
        setOpen(o);
      }}
      actions={actions.map((a) => ({
        label: a.label,
        accessibilityLabel: a.label,
        icon: icon(a.Icon),
        color: c.primary,
        style: { backgroundColor: c.primarySoft },
        labelTextColor: c.fg,
        onPress: () => quick(a.flow),
      }))}
    />
  );
}

function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useUnreadActivity();
  const current = state.routes[state.index]?.name;
  const showFab = current !== "settings";
  // Paper variant: Material You navigation bar.
  return (
    <>
      <View style={styles.bar}>
        <BottomNavigation.Bar
          navigationState={{
            index: state.index,
            routes: state.routes.map((r) => ({
              key: r.key,
              title: LABELS[r.name] ?? r.name,
              name: r.name,
              ...(r.name === "activity" && current !== "activity" && unread ? { badge: unread } : {}),
            })),
          }}
          safeAreaInsets={{ bottom: insets.bottom }}
          style={{ backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}
          activeIndicatorStyle={{ backgroundColor: c.primarySoft }}
          activeColor={c.primary}
          inactiveColor={c.mutedFg}
          renderIcon={({ route, color }) => {
            const I = ICONS[(route as { name?: string }).name ?? ""] ?? Home;
            return <I size={22} color={color} />;
          }}
          getAccessibilityLabel={({ route }) => {
            const r = route as { title?: string; badge?: number };
            return r.badge ? `${r.title}, ${r.badge} new` : (r.title ?? "");
          }}
          onTabPress={({ route, preventDefault }) => {
            const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (event.defaultPrevented) preventDefault();
            else if (state.routes[state.index]?.key !== route.key) navigateToTab(route.key);
          }}
        />
      </View>
      {showFab ? <QuickAddFab bottom={Math.max(insets.bottom, 0) + 80} /> : null}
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
  bar: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
