import { useLiveRead } from "@/data/useData";
import { db } from "@/data/db";
import { getLastSeen } from "@/data/activity";

/** How many activity entries came in since the Activity tab was last opened. */
export function useUnreadActivity(): number {
  return useLiveRead(
    () => {
      const seen = getLastSeen();
      // Counted by SQLite: reading every entry here slowed each start.
      return db.activity.countAboveSync("ts", seen);
    },
    ["activity", "meta"],
    "unread",
  );
}
