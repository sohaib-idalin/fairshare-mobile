import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { Redirect, Tabs, router } from "expo-router";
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
const PREPARE = ["/friends", "/groups", "/activity", "/settings"] as const;

export default function TabsLayout() {
  const onboarded = useSettings((s) => s.onboarded);
  const set = useSettings((s) => s.set);
  const unread = useUnreadActivity();
  const insets = useSafeAreaInsets();
  // A tab is only built the first time it's opened, so the first switch after
  // starting the app had to build the whole page before anything moved. Once
  // Home is on screen, the other tabs are built one by one in the background
  // (a press still comes first), and opening them only shows them. Their
  // fade-in still plays on every visit: it starts when a tab comes into view.
  useEffect(() => {
    if (!onboarded) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const queue = [...PREPARE];
    const next = () => {
      const href = queue.shift();
      if (cancelled || !href) return;
      router.prefetch(href);
      timer = setTimeout(next, 150);
    };
    timer = setTimeout(next, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [onboarded]);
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
            options={{ title: t.label }}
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
