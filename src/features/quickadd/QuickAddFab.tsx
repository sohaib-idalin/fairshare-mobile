import { BackHandler, StyleSheet, View } from "react-native";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "expo-router";
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { EASE_EMPHASIZED } from "@/ui/motion";
import { addShrink } from "@/ui/scrollChrome";
import {
  ArrowLeftRight,
  Boxes,
  Plus,
  Receipt,
  UserPlus,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable } from "@/ui/Pressable";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { useTheme } from "@/ui/theme/ThemeProvider";
import { useQuickAdd, type QuickAddFlow } from "./store";
import { sfx } from "@/lib/sound";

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
  // Settings has nothing to add to, so the button stays off that page.
  const hidden = usePathname() === "/settings";

  // One progress value drives everything, like the web app: the button
  // narrows to a circle and its plus turns into a cross, the scrim fades, and
  // the rows rise one after another. The menu stays mounted until it has
  // faded out, so closing animates too.
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  const [mounted, setMounted] = useState(false);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open) sfx.pop();
    const done = (finished?: boolean) => {
      "worklet";
      if (finished && !open) runOnJS(setMounted)(false);
    };
    p.set(
      withTiming(
        open ? 1 : 0,
        { duration: reduced ? 0 : MENU_MS, easing: EASE_EMPHASIZED },
        done,
      ),
    );
  }, [open, p, reduced]);

  const scrim = useAnimatedStyle(() => ({ opacity: p.value }));
  // The button is a circle while the menu is open or the page has scrolled
  // down, whichever is further along.
  const button = useAnimatedStyle(() => {
    const round = Math.max(p.value, addShrink.value);
    return {
      width: interpolate(round, [0, 1], [EXTENDED_W, 56]),
      borderRadius: interpolate(round, [0, 1], [18, 28]),
    };
  });
  const plus = useAnimatedStyle(() => ({
    transform: [{ rotate: `${p.value * 135}deg` }],
  }));
  const label = useAnimatedStyle(() => {
    const round = Math.max(p.value, addShrink.value);
    return {
      opacity: interpolate(round, [0, 0.5], [1, 0], Extrapolation.CLAMP),
      maxWidth: interpolate(round, [0, 1], [LABEL_W, 0]),
    };
  });

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setMenu(false);
      return true;
    });
    return () => sub.remove();
  }, [open, setMenu]);

  if (hidden && !open) return null;
  return (
    <>
      {mounted ? (
        <View
          style={[StyleSheet.absoluteFill, { zIndex: 40 }]}
          pointerEvents={open ? "auto" : "none"}
        >
          <Animated.View style={[StyleSheet.absoluteFill, scrim]}>
            <Pressable
              onPress={() => setMenu(false)}
              accessibilityLabel="Close quick add"
              className="bg-scrim/50"
              style={StyleSheet.absoluteFill}
              dim={1}
            />
          </Animated.View>
          <View
            className="absolute right-4 items-end gap-2.5"
            style={{ bottom: bottomInset + 88 }}
            accessibilityRole="menu"
          >
            {actions.map((a, i) => (
              <MenuRow
                key={a.label}
                index={i}
                count={actions.length}
                progress={p}
              >
                <Pressable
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
              </MenuRow>
            ))}
          </View>
        </View>
      ) : null}
      <Animated.View
        style={[
          {
            position: "absolute",
            right: 16,
            height: 56,
            bottom: bottomInset + 16,
            zIndex: 41,
            overflow: "hidden",
            backgroundColor: c("primary"),
            boxShadow: `0 8px 22px ${c("primary", 0.35)}`,
          },
          button,
        ]}
      >
        <Pressable
          testID="quick-add"
          onPress={() => setMenu(!open)}
          accessibilityLabel={open ? "Close quick add" : "Quick add"}
          accessibilityState={{ expanded: open }}
          className="h-14 flex-row items-center justify-center"
          haptic
        >
          <Animated.View style={plus}>
            <Icon icon={Plus} size={24} tone="primary-fg" strokeWidth={2.4} />
          </Animated.View>
          <Animated.View style={[{ overflow: "hidden" }, label]}>
            <Text
              variant="body"
              weight="semibold"
              tone="on-primary"
              numberOfLines={1}
              style={{ paddingLeft: 8 }}
            >
              Add
            </Text>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </>
  );
}

const MENU_MS = 240;
const EXTENDED_W = 116;
const LABEL_W = 48;
/** How far apart the rows start, as in the web app. */
const STAGGER_MS = 30;

/** One menu row: rises 12 px and fades in, the bottom row first. */
function MenuRow({
  index,
  count,
  progress,
  children,
}: {
  index: number;
  count: number;
  progress: SharedValue<number>;
  children: ReactNode;
}) {
  const delay = (count - 1 - index) * STAGGER_MS;
  const style = useAnimatedStyle(() => {
    const t = Math.min(
      1,
      Math.max(
        0,
        (progress.value * MENU_MS - delay) /
          (MENU_MS - (count - 1) * STAGGER_MS),
      ),
    );
    return { opacity: t, transform: [{ translateY: (1 - t) * 12 }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}
