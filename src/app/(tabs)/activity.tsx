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
import { useClockOnFocus } from "@/ui/useClockOnFocus";

export default function Activity() {
  const focused = useIsFocused();
  // Read again only while the tab is on screen: built in the background, it
  // would otherwise re-read and sort the whole history after every save.
  const entries = useLiveRead(
    () => db.activity.allSync().sort((a, b) => b.ts - a.ts),
    ["activity"],
    "all",
    !focused,
  );
  const now = useClockOnFocus();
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
        <Text tone="muted" className="mb-4 px-1">
          Everything that changed, newest first. Kept on this phone.
        </Text>
        <ActivityFeed
          entries={entries}
          emptyBody="Friends, groups and expenses you add show up here."
          unreadAfter={seenAtOpen}
          now={now}
        />
      </Screen>
    </View>
  );
}
