import { useState } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import {
  Activity as ActivityIcon,
  ArchiveRestore,
  ArrowLeftRight,
  Bell,
  Boxes,
  ChevronRight,
  Cloud,
  GitMerge,
  HandCoins,
  LogOut,
  Receipt,
  Share2,
  Trash2,
  UserPlus,
  type LucideIcon,
} from "lucide-react-native";
import { Text } from "@/ui/Text";
import { Money } from "@/ui/Money";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/Button";
import { EmptyState } from "@/ui/Controls";
import { Pressable } from "@/ui/Pressable";
import { cn } from "@/ui/cn";
import { dayLabel, relativeTime } from "@/lib/dates";
import type { ActivityEntry, ActivityKind } from "@/domain/types";
import { activityHref } from "./links";

const ICONS: Record<ActivityKind, LucideIcon> = {
  "friend.add": UserPlus,
  "friend.merge": GitMerge,
  "friend.delete": Trash2,
  "txn.add": ArrowLeftRight,
  "txn.settle": HandCoins,
  "group.add": Boxes,
  "group.delete": Trash2,
  "expense.add": Receipt,
  "expense.settle": HandCoins,
  "reminder.sent": Bell,
  "sync.conflict": GitMerge,
  "share.start": Share2,
  "share.join": UserPlus,
  "share.leave": LogOut,
  "tier.change": Cloud,
  "backup.restore": ArchiveRestore,
};

function localISO(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The day-grouped feed, for the Activity tab and a group's Activity tab. */
export function ActivityFeed({
  entries,
  emptyBody,
  unreadAfter = Infinity,
}: {
  entries: ActivityEntry[];
  emptyBody: string;
  unreadAfter?: number;
}) {
  const [limit, setLimit] = useState(80);
  if (entries.length === 0)
    return (
      <EmptyState
        icon={ActivityIcon}
        title="No activity yet"
        body={emptyBody}
      />
    );

  const days: { day: string; items: ActivityEntry[] }[] = [];
  for (const e of entries.slice(0, limit)) {
    const d = dayLabel(localISO(e.ts));
    const last = days[days.length - 1];
    if (last && last.day === d) last.items.push(e);
    else days.push({ day: d, items: [e] });
  }

  return (
    <View className="gap-4">
      {days.map((g) => (
        <View key={g.day}>
          <Text
            variant="label"
            weight="semibold"
            tone="muted"
            className="mb-1.5 px-1"
          >
            {g.day}
          </Text>
          <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
            {g.items.map((a, i) => {
              const href = activityHref(a.link);
              const fresh = a.ts > unreadAfter;
              return (
                <Pressable
                  key={a.id}
                  onPress={() => href && router.push(href as Href)}
                  dim={href ? 0.6 : 1}
                  accessibilityRole={href ? "link" : "text"}
                  className={cn(
                    "min-h-[64px] flex-row items-center gap-3 px-4 py-3",
                    i > 0 && "border-t border-border/50",
                  )}
                >
                  <View
                    className={cn(
                      "h-10 w-10 items-center justify-center rounded-full",
                      fresh ? "bg-primary" : "bg-primary-soft",
                    )}
                  >
                    <Icon
                      icon={ICONS[a.kind] ?? ActivityIcon}
                      size={18}
                      tone={fresh ? "primary-fg" : "primary"}
                    />
                  </View>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      numberOfLines={2}
                      weight={fresh ? "semibold" : "normal"}
                    >
                      {a.title}
                    </Text>
                    <Text variant="caption" tone="muted" numberOfLines={1}>
                      {a.subtitle ? `${a.subtitle} · ` : ""}
                      {relativeTime(a.ts)}
                    </Text>
                  </View>
                  {a.amountMinor != null && a.currency ? (
                    <Money
                      minor={a.amountMinor}
                      currency={a.currency}
                      variant="label"
                      weight="semibold"
                    />
                  ) : href ? (
                    <Icon icon={ChevronRight} size={16} tone="muted-fg" />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      {entries.length > limit ? (
        <Button
          label="Show older"
          variant="ghost"
          onPress={() => setLimit((l) => l + 80)}
        />
      ) : null}
    </View>
  );
}
