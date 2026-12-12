import { View } from "react-native";
import { History } from "lucide-react-native";
import { Text } from "@/ui/Text";
import { Money } from "@/ui/Money";
import { EmptyState } from "@/ui/Controls";
import { cn } from "@/ui/cn";
import { useLiveRead } from "@/data/useData";
import { db } from "@/data/db";
import { relativeTime } from "@/lib/dates";

/** What changed in this group, newest first. Kept on this phone. */
export function ActivityTab({ groupId }: { groupId: string }) {
  const prefix = `/groups/${groupId}`;
  const entries = useLiveRead(
    () =>
      db.activity
        .allSync()
        .filter(
          (a) =>
            a.link === prefix ||
            a.link?.startsWith(`${prefix}/`) ||
            a.link?.startsWith(`${prefix}?`),
        )
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 100),
    ["activity"],
    groupId,
  );

  if (entries.length === 0)
    return (
      <EmptyState
        icon={History}
        title="No activity yet"
        body="Changes to this group show up here."
      />
    );

  return (
    <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
      {entries.map((a, i) => (
        <View
          key={a.id}
          className={cn(
            "flex-row items-center gap-3 px-4 py-3",
            i > 0 && "border-t border-border/50",
          )}
        >
          <View className="min-w-0 flex-1 gap-0.5">
            <Text numberOfLines={2}>{a.title}</Text>
            <Text variant="caption" tone="muted">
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
          ) : null}
        </View>
      ))}
    </View>
  );
}
