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

export default function Activity() {
  const focused = useIsFocused();
  const entries = useLiveRead(
    () => db.activity.allSync().sort((a, b) => b.ts - a.ts),
    ["activity"],
    "all",
  );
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
        />
      </Screen>
    </View>
  );
}
