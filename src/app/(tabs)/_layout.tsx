import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Redirect, Tabs } from "expo-router";
import { Bell, Boxes, Home, Settings, Users } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TabBar, type TabItem } from "@/ui/TabBar";
import { QuickAddFab } from "@/features/quickadd/QuickAddFab";
import { QuickAddHost } from "@/features/quickadd/QuickAddHost";
import { SharedReceipts } from "@/features/quickadd/SharedReceipts";
import { useSettings } from "@/features/settings/store";
import { useUnreadActivity } from "@/features/activity/unread";
import { db } from "@/data/db";

const TABS: Omit<TabItem, "badge">[] = [
  { name: "index", label: "Home", icon: Home },
  { name: "friends", label: "Friends", icon: Users },
  { name: "groups", label: "Groups", icon: Boxes },
  { name: "activity", label: "Activity", icon: Bell },
  { name: "settings", label: "Settings", icon: Settings },
];

/** The tabs built in the background once Home is up, the likeliest first. */
const PREPARE = ["friends", "groups", "activity", "settings"];
/** Time after Home appears before the first tab is built, then between tabs. */
const FIRST_MS = 300;
const NEXT_MS = 150;

export default function TabsLayout() {
  const onboarded = useSettings((s) => s.onboarded);
  const set = useSettings((s) => s.set);
  const unread = useUnreadActivity();
  const insets = useSafeAreaInsets();
  // A tab is only built the first time it's opened, so the first switch after
  // starting the app had to build the whole page before anything moved. Once
  // Home is on screen, the other tabs are built one at a time: each tab stops
  // being "lazy" in turn, and the tabs navigator builds it in place. That
  // happens inside the tabs themselves, so a page opened on top (Search, a
  // friend) is left alone, and a tab is built once, whichever tab is tapped
  // meanwhile. Opening a built tab only shows it, and its fade-in still plays.
  const [prepared, setPrepared] = useState(0);
  useEffect(() => {
    if (!onboarded || prepared >= PREPARE.length) return;
    const timer = setTimeout(
      () => setPrepared((n) => n + 1),
      prepared === 0 ? FIRST_MS : NEXT_MS,
    );
    return () => clearTimeout(timer);
  }, [onboarded, prepared]);
  if (!onboarded) {
    // A phone that already holds data isn't starting for the first time.
    if ((db.friends.allSync().length || db.groups.allSync().length) > 0)
      set({ onboarded: true });
    else return <Redirect href="/welcome" />;
  }
  const items = TABS.map((t) =>
    t.name === "activity" ? { ...t, badge: unread } : t,
  );
  return (
    <View className="flex-1 bg-bg">
      <Tabs
        screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }}
        tabBar={(p) => (
          <TabBar
            items={items}
            activeName={p.state.routes[p.state.index]?.name ?? "index"}
            onSelect={(name) => {
              const r = p.state.routes.find((x) => x.name === name);
              if (r) p.navigateToTab(r.key);
            }}
          />
        )}
      >
        {TABS.map((t) => (
          <Tabs.Screen
            key={t.name}
            name={t.name}
            options={{
              title: t.label,
              lazy: !PREPARE.slice(0, prepared).includes(t.name),
            }}
          />
        ))}
      </Tabs>
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <QuickAddFab bottomInset={80 + insets.bottom} />
      </View>
      <QuickAddHost />
      <SharedReceipts />
    </View>
  );
}
