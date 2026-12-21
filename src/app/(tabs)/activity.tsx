import { useEffect, useState } from "react";
import { View } from "react-native";
import { useIsFocused } from "expo-router";
import { TopBar } from "@/ui/TopBar";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { useLiveRead } from "@/data/useData";
import { db } from "@/data/db";
import { getLastSeen, markActivitySeen } from "@/data/activity";
import { ActivityFeed } from "@/features/activity/ActivityFeed";
import { heldWhenHidden } from "@/ui/Freeze";

const PAGE = 160;

function Activity() {
  const focused = useIsFocused();
  // Only the newest entries are read, more as you ask for older ones: the
  // whole history made the tab's first opening slow on a long-used phone.
  const [want, setWant] = useState(PAGE);
  const entries = useLiveRead(
    () => db.activity.latestSync("ts", want),
    ["activity"],
    `latest-${want}`,
  );
  const total = useLiveRead(() => db.activity.countSync(), ["activity"], "count");
  // What was new when the tab opened stays marked until you leave it.
  const [seenAtOpen, setSeenAtOpen] = useState(getLastSeen);
  useEffect(() => {
    if (!focused) return;
    markActivitySeen();
    return () => setSeenAtOpen(getLastSeen());
  }, [focused, entries.length]);
  return (
    <View className="flex-1 bg-bg">
      <TopBar large title="Activity" />
      <Screen>
        <Text variant="label" tone="muted" weight="normal" className="mb-5 px-1">
          Everything that changed, newest first. Kept on this phone.
        </Text>
        <ActivityFeed
          entries={entries}
          emptyBody="Friends, groups and expenses you add show up here."
          unreadAfter={seenAtOpen}
          moreAvailable={total > entries.length}
          onMore={() => setWant((w) => w + PAGE)}
        />
      </Screen>
    </View>
  );
}

// Held as it is while another tab is open (see ui/Freeze).
export default heldWhenHidden(Activity);
