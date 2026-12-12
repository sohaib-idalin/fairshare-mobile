import { useEffect } from 'react';
import { View } from 'react-native';
import { Bell } from 'lucide-react-native';
import { useIsFocused } from 'expo-router';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { EmptyState } from '@/ui/Controls';
import { ListGroup } from '@/ui/Card';
import { ListRow } from '@/ui/ListRow';
import { useLiveRead } from '@/data/useData';
import { db } from '@/data/db';
import { markActivitySeen } from '@/data/activity';

export default function Activity() {
  const focused = useIsFocused();
  const entries = useLiveRead(() => db.activity.allSync().sort((a, b) => b.ts - a.ts), ['activity'], 'all');
  useEffect(() => {
    if (focused) markActivitySeen();
  }, [focused, entries.length]);
  return (
    <View className="flex-1 bg-bg">
      <TopBar large title="Activity" />
      <Screen>
        {entries.length === 0 ? (
          <EmptyState icon={Bell} title="Nothing yet" body="Friends, groups and expenses you add show up here." />
        ) : (
          <ListGroup>
            {entries.map((a) => (
              <ListRow key={a.id} title={a.title} subtitle={new Date(a.ts).toLocaleString()} />
            ))}
          </ListGroup>
        )}
      </Screen>
    </View>
  );
}
