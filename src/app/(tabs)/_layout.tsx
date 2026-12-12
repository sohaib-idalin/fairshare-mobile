import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { Tabs } from "expo-router";
import Animated, {
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import { useTheme } from "@/theme/theme";
import { radius } from "@/theme/tokens";
import { PressableScale } from "@/ui/PressableScale";
import { Text } from "@/ui/Text";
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
} from "@/ui/Icon";
import { ActionSheet } from "@/ui/ActionSheet";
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
    opacity: reduceMotion ? (focused ? 1 : 0) : withSpring(focused ? 1 : 0),
    transform: [
      {
        scaleX: reduceMotion
          ? 1
          : withSpring(focused ? 1 : 0.4, { damping: 14, stiffness: 220 }),
      },
    ],
  }));
  const icon = useAnimatedStyle(() => ({
    transform: [
      { translateY: reduceMotion ? 0 : withSpring(focused ? -1 : 0) },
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
      scaleTo={0.9}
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
        <Animated.View style={icon}>
          <Icon
            size={22}
            color={focused ? c.primary : c.mutedFg}
            strokeWidth={focused ? 2.4 : 2}
          />
        </Animated.View>
        {badge > 0 ? (
          <View
            style={[
              styles.badge,
              { backgroundColor: c.debt, borderColor: c.surface },
            ]}
          >
            <Text
              variant="caption"
              style={{
                color: "#fff",
                fontSize: 10,
                lineHeight: 13,
                fontWeight: "700",
              }}
            >
              {badge > 9 ? "9+" : badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text
        variant="caption"
        style={{ color: focused ? c.fg : c.mutedFg, fontSize: 11 }}
      >
        {LABELS[name] ?? name}
      </Text>
    </PressableScale>
  );
}

/** The floating "add" button above the tab bar, with the four quick actions. */
function QuickAddFab({ bottom }: { bottom: number }) {
  const { c } = useTheme();
  const quick = useQuickAdd((s) => s.open);
  const [open, setOpen] = useState(false);
  const pick = (flow: Parameters<typeof quick>[0]) => () => {
    setOpen(false);
    quick(flow);
  };
  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Quick add"
        accessibilityHint="Add a transaction, an expense, a friend or a group"
        onPress={() => {
          haptic.light();
          sfx.pop();
          setOpen(true);
        }}
        scaleTo={0.92}
        style={[
          styles.fab,
          { bottom, backgroundColor: c.primary, shadowColor: c.primary },
        ]}
      >
        <Plus size={26} color={c.primaryFg} strokeWidth={2.6} />
      </PressableScale>
      <ActionSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Add"
        actions={[
          {
            label: "Add expense",
            hint: "Split a bill in a group",
            icon: (col) => <Receipt size={20} color={col} />,
            onPress: pick("pickGroup"),
          },
          {
            label: "Add transaction",
            hint: "Money between you and a friend",
            icon: (col) => <ArrowLeftRight size={20} color={col} />,
            onPress: pick("pickFriend"),
          },
          {
            label: "New friend",
            hint: "Someone to track a balance with",
            icon: (col) => <UserPlus size={20} color={col} />,
            onPress: pick("newFriend"),
          },
          {
            label: "New group",
            hint: "A trip, a flat, an event",
            icon: (col) => <UsersRound size={20} color={col} />,
            onPress: pick("newGroup"),
          },
        ]}
      />
    </>
  );
}

function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useUnreadActivity();
  const current = state.routes[state.index]?.name;
  const showFab = current === "friends" || current === "groups";
  return (
    <>
      {showFab ? (
        <QuickAddFab bottom={Math.max(insets.bottom, 10) + 76} />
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
