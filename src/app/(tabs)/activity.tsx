import { useEffect, useState } from 'react';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/useData';
import { useSettings } from '@/state/settings';
import { Screen } from '@/ui/Screen';
import { ActivityFeed } from '@/features/activity/ActivityFeed';

export default function ActivityScreen() {
  const entries = useLiveQuery(() => db.activity.orderBy('ts').reverse().toArray(), []);
  // Highlight what's new since the last visit, then mark it all as seen.
  const [seenBefore] = useState(() => useSettings.getState().activitySeenAt ?? 0);
  useEffect(() => {
    useSettings.getState().set({ activitySeenAt: Date.now() });
  }, [entries?.length]);
  return (
    <Screen title="Activity" subtitle="Everything that changed, newest first">
      {entries ? <ActivityFeed entries={entries} emptyBody="Friends, payments and expenses you add show up here." lastSeen={seenBefore} /> : null}
    </Screen>
  );
}
