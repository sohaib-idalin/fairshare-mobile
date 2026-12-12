import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { router } from 'expo-router';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/useData';
import { relativeTime } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Empty } from '@/ui/Empty';
import { Activity as ActivityIcon } from '@/ui/Icon';
import { Amount } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { enter } from '@/features/rows';

/** Web links look like /friends/<id>; the app's routes are /friend/<id>. */
function appPath(link: string | undefined): string | null {
  const m = link?.match(/^\/(friends|groups)\/([^/?#]+)/);
  if (!m) return null;
  return `/${m[1] === 'friends' ? 'friend' : 'group'}/${m[2]}`;
}

export default function ActivityScreen() {
  const { c, reduceMotion } = useTheme();
  const entries = useLiveQuery(() => db.activity.orderBy('ts').reverse().limit(150).toArray(), []);
  return (
    <Screen title="Activity" subtitle="What changed on this phone">
      {entries && entries.length === 0 ? <Empty icon={<ActivityIcon size={30} color={c.primary} />} title="Nothing yet" body="Friends, payments and expenses you add show up here." /> : null}
      {entries?.map((e, i) => {
        const path = appPath(e.link);
        return (
          <Animated.View key={e.id} entering={enter(i, reduceMotion)}>
            <PressableScale
              disabled={!path}
              onPress={() => path && router.push(path as never)}
              style={{ flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}
            >
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary }} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong" numberOfLines={2}>
                  {e.title}
                </Text>
                <Text variant="caption" tone="muted">
                  {[e.subtitle, relativeTime(e.ts)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {e.amountMinor !== undefined && e.currency ? <Amount minor={e.amountMinor} currency={e.currency} /> : null}
            </PressableScale>
          </Animated.View>
        );
      })}
    </Screen>
  );
}
