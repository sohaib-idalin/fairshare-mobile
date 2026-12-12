import { motion } from '@/ui/motion';
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { seedDemo } from '@/data/dataio';
import { activeFriends, allPeopleBalances, magnitude, overallTotals } from '@/data/select';
import { useAppData } from '@/data/useData';
import { greeting, todayLabel } from '@/shared/lib/greeting';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Empty } from '@/ui/Empty';
import { HandCoins, Sparkles, UserPlus, UsersRound } from '@/ui/Icon';
import { CountUpAmount, formatSigned } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { Screen, SectionLabel } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { AddFriendSheet } from '@/features/FriendSheets';
import { NewGroupSheet } from '@/features/GroupSheets';
import { BalanceRow } from '@/features/rows';

function Hero() {
  const data = useAppData();
  const { c, reduceMotion } = useTheme();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  if (!data) return null;
  const t = overallTotals(data);
  const currencies = Object.keys(t.net);
  const main = currencies.includes(defaultCurrency) ? defaultCurrency : (currencies[0] ?? defaultCurrency);
  const net = t.net[main] ?? 0;
  const others = currencies.filter((x) => x !== main);
  return (
    <Animated.View entering={motion(FadeInUp.springify().damping(16), reduceMotion)}>
      <LinearGradient colors={[c.primary, c.primarySoft]} start={{ x: 0, y: 0 }} end={{ x: 1.2, y: 1.4 }} style={{ borderRadius: radius.xl, padding: space.xl, gap: space.sm }}>
        <Text variant="label" tone="onPrimary" style={{ opacity: 0.85 }}>
          {net > 0 ? 'Overall, you’re owed' : net < 0 ? 'Overall, you owe' : 'You’re all square'}
        </Text>
        <View style={{ backgroundColor: c.surface, alignSelf: 'flex-start', borderRadius: radius.lg, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
          <CountUpAmount minor={net} currency={main} />
        </View>
        <View style={{ flexDirection: 'row', gap: space.lg, marginTop: space.xs }}>
          <Text variant="caption" tone="onPrimary">
            Owed to you {formatSigned(t.owed[main] ?? 0, main)}
          </Text>
          <Text variant="caption" tone="onPrimary">
            You owe {formatSigned(t.owe[main] ?? 0, main)}
          </Text>
        </View>
        {others.length ? (
          <Text variant="caption" tone="onPrimary" style={{ opacity: 0.85 }}>
            Also {others.map((cur) => formatSigned(t.net[cur] ?? 0, cur, true)).join(' · ')}
          </Text>
        ) : null}
      </LinearGradient>
    </Animated.View>
  );
}

function Quick({ icon, label, onPress, i }: { icon: React.ReactNode; label: string; onPress: () => void; i: number }) {
  const { c, reduceMotion } = useTheme();
  return (
    <Animated.View entering={motion(FadeInDown.delay(80 + i * 60).springify().damping(16), reduceMotion)} style={{ flex: 1 }}>
      <PressableScale onPress={onPress} style={{ backgroundColor: c.surface, borderRadius: radius.lg, paddingVertical: space.lg, alignItems: 'center', gap: space.sm }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
        <Text variant="label">{label}</Text>
      </PressableScale>
    </Animated.View>
  );
}

export default function Home() {
  const data = useAppData();
  const { c } = useTheme();
  const { displayName, defaultCurrency } = useSettings();
  const [addFriend, setAddFriend] = useState(false);
  const [newGroup, setNewGroup] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const people = data ? allPeopleBalances(data).sort((a, b) => magnitude(b.net) - magnitude(a.net)).slice(0, 5) : [];
  const empty = data && activeFriends(data).length === 0 && data.groups.length === 0;

  return (
    <Screen title={greeting(displayName && displayName !== 'You' ? displayName : '')} subtitle={todayLabel()}>
      <Hero />
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Quick i={0} label="Add friend" icon={<UserPlus size={22} color={c.primary} />} onPress={() => setAddFriend(true)} />
        <Quick i={1} label="New group" icon={<UsersRound size={22} color={c.primary} />} onPress={() => setNewGroup(true)} />
        <Quick i={2} label="Friends" icon={<HandCoins size={22} color={c.primary} />} onPress={() => router.navigate('/friends')} />
      </View>
      {empty ? (
        <Empty
          icon={<Sparkles size={30} color={c.primary} />}
          title="Nothing to split yet"
          body="Add a friend or a group to start, or try it with some sample data."
          action={
            <Button
              kind="tonal"
              label="Try a demo"
              busy={seeding}
              onPress={async () => {
                setSeeding(true);
                await seedDemo(displayName || 'You', defaultCurrency);
                setSeeding(false);
                toast('Added sample friends and a group');
              }}
            />
          }
        />
      ) : people.length ? (
        <>
          <SectionLabel>Biggest balances</SectionLabel>
          {people.map((p, i) => (
            <BalanceRow key={p.friendId} index={i} name={p.name} color={p.color} net={p.net} onPress={() => router.push(`/friend/${p.friendId}`)} />
          ))}
        </>
      ) : (
        <Text tone="muted" center style={{ marginTop: space.lg }}>
          Everyone’s settled up.
        </Text>
      )}
      <AddFriendSheet visible={addFriend} onClose={() => setAddFriend(false)} />
      <NewGroupSheet visible={newGroup} onClose={() => setNewGroup(false)} onCreated={(g) => router.push(`/group/${g.id}`)} />
    </Screen>
  );
}
