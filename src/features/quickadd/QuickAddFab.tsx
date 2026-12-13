import { BackHandler, StyleSheet, View } from "react-native";
import { useEffect } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  ArrowLeftRight,
  Boxes,
  Plus,
  Receipt,
  UserPlus,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable } from "@/ui/Pressable";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { useTheme } from "@/ui/theme/ThemeProvider";
import { useQuickAdd, type QuickAddFlow } from "./store";

interface Action {
  label: string;
  hint: string;
  icon: LucideIcon;
  flow: NonNullable<QuickAddFlow>;
}

const ACTIONS: Action[] = [
  {
    label: "Add expense",
    hint: "Split a bill in a group",
    icon: Receipt,
    flow: { type: "pickGroup" },
  },
  {
    label: "Add transaction",
    hint: "Money between you and a friend",
    icon: ArrowLeftRight,
    flow: { type: "pickFriend" },
  },
  {
    label: "New friend",
    hint: "Someone to track a balance with",
    icon: UserPlus,
    flow: { type: "newFriend" },
  },
  {
    label: "New group",
    hint: "A trip, a flat, an event",
    icon: Boxes,
    flow: { type: "newGroup" },
  },
];

/** Points the two add actions at the friend or group on screen, so they don't ask which one. */
export function contextualActions(ctx: {
  groupId?: string;
  friendId?: string;
}): Action[] {
  return ACTIONS.map((a) => {
    if (ctx.groupId && a.flow.type === "pickGroup")
      return {
        ...a,
        hint: "In this group",
        flow: { type: "expense", groupId: ctx.groupId },
      };
    if (ctx.friendId && a.flow.type === "pickFriend")
      return {
        ...a,
        hint: "With this friend",
        flow: { type: "txn", friendId: ctx.friendId },
      };
    return a;
  });
}

/**
 * The web app's extended "Add" button, bottom right above the tab bar, with
 * its menu of four labelled rows over a dimmed screen. It fills the screen;
 * `bottomInset` is the tab bar height, so the button sits just above it.
 */
export function QuickAddFab({
  context = {},
  bottomInset = 0,
}: {
  context?: { groupId?: string; friendId?: string };
  bottomInset?: number;
}) {
  const { c } = useTheme();
  const open = useQuickAdd((s) => s.menuOpen);
  const setMenu = useQuickAdd((s) => s.setMenu);
  const start = useQuickAdd((s) => s.open);
  const actions = contextualActions(context);

  // A plain opacity fade. A layout "entering" animation sometimes stayed at
  // its first frame on Android, leaving the menu open but invisible.
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = open ? withTiming(1, { duration: 180 }) : 0;
  }, [open, shown]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setMenu(false);
      return true;
    });
    return () => sub.remove();
  }, [open, setMenu]);

  return (
    <>
      {open ? (
        <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 40 }, fade]}>
          <Pressable
            onPress={() => setMenu(false)}
            accessibilityLabel="Close quick add"
            className="bg-scrim/50"
            style={StyleSheet.absoluteFill}
            dim={1}
          />
          <View
            className="absolute right-4 items-end gap-2.5"
            style={{ bottom: bottomInset + 88 }}
            accessibilityRole="menu"
          >
            {actions.map((a) => (
              <Pressable
                key={a.label}
                testID={`quick-${a.flow.type}`}
                onPress={() => start(a.flow)}
                accessibilityRole="menuitem"
                className="min-h-14 flex-row items-center gap-3 rounded-full bg-elevated py-2 pl-2 pr-5"
                style={{ boxShadow: `0 6px 20px ${c("shadow", 0.22)}` }}
                haptic
              >
                <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-soft">
                  <Icon icon={a.icon} size={19} tone="primary" />
                </View>
                <View>
                  <Text variant="label" weight="semibold">
                    {a.label}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {a.hint}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ) : null}
      <Pressable
        testID="quick-add"
        onPress={() => setMenu(!open)}
        accessibilityLabel={open ? "Close quick add" : "Quick add"}
        accessibilityState={{ expanded: open }}
        className={
          open
            ? "absolute right-4 h-14 w-14 items-center justify-center rounded-full bg-primary"
            : "absolute right-4 h-14 flex-row items-center justify-center gap-2 rounded-[18px] bg-primary px-5"
        }
        style={{
          bottom: bottomInset + 16,
          zIndex: 41,
          boxShadow: `0 8px 22px ${c("primary", 0.35)}`,
        }}
        haptic
      >
        <Icon
          icon={open ? X : Plus}
          size={24}
          tone="primary-fg"
          strokeWidth={2.4}
        />
        {open ? null : (
          <Text variant="body" weight="semibold" tone="on-primary">
            Add
          </Text>
        )}
      </Pressable>
    </>
  );
}
