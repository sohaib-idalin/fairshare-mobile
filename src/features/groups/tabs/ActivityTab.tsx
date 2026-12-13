import { useLiveRead } from "@/data/useData";
import { db } from "@/data/db";
import { ActivityFeed } from "@/features/activity/ActivityFeed";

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
        .sort((a, b) => b.ts - a.ts),
    ["activity"],
    groupId,
  );
  return (
    <ActivityFeed
      entries={entries}
      emptyBody="Changes to this group show up here."
    />
  );
}
