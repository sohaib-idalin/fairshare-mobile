import { motion } from '@/ui/motion';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { seedDemo } from '@/data/dataio';
import { activeFriends, allPeopleBalances, overallTotals } from '@/data/select';
import type { AppData } from '@/data/useData';
import { convertMapTo } from '@/domain/rates';
import { getCategory } from '@/shared/lib/categories';
import { humaneDate, relativeTime } from '@/shared/lib/dates';
import { useAppData } from '@/data/useData';
import { greeting, todayLabel } from '@/shared/lib/greeting';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Empty } from '@/ui/Empty';
import { ArrowLeftRight, CategoryIcon, ChevronRight, HandCoins, Receipt, Search, Sparkles, TrendingUp, UserPlus, UsersRound } from '@/ui/Icon';
import { Amount, CountUpAmount, formatSigned } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { IconButton, Screen, SectionLabel } from '@/ui/Screen';
import { Bone, ListSkeleton } from '@/ui/Skeleton';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { AndroidAppCard } from '@/features/AndroidApp';
import { useQuickAdd } from '@/features/quickadd';
import { BalanceRow } from '@/features/rows';

function Hero() {
  const data = useAppData();
  const { c, reduceMotion } = useTheme();
  const { defaultCurrency, convertTotals, rates } = useSettings();
  if (!data) return null;
  const t = overallTotals(data);
  const currencies = Object.keys(t.net).filter((k) => (t.net[k] ?? 0) !== 0 || (t.owed[k] ?? 0) !== 0 || (t.owe[k] ?? 0) !== 0);
  // With several currencies and "converted totals" on, show one approximate
  // figure in the default currency instead of picking one currency.
  const converted = convertTotals && currencies.some((k) => k !== defaultCurrency);
  const main = converted || currencies.includes(defaultCurrency) || !currencies.length ? defaultCurrency : currencies[0]!;
  const net = converted ? convertMapTo(t.net, defaultCurrency, rates).total : (t.net[main] ?? 0);
  const owed = converted ? convertMapTo(t.owed, defaultCurrency, rates).total : (t.owed[main] ?? 0);
  const owe = converted ? convertMapTo(t.owe, defaultCurrency, rates).total : (t.owe[main] ?? 0);
  const others = converted ? [] : currencies.filter((x) => x !== main);
  const share = owed + Math.abs(owe) > 0 ? owed / (owed + Math.abs(owe)) : 0.5;
  return (
    <Animated.View entering={motion(FadeInUp.springify().damping(16), reduceMotion)}>
      <LinearGradient colors={[c.primary, c.primarySoft]} start={{ x: 0, y: 0 }} end={{ x: 1.2, y: 1.4 }} style={{ borderRadius: radius.xl, padding: space.xl, gap: space.sm }}>
        <Text variant="label" tone="onPrimary" style={{ opacity: 0.85 }}>
          {net > 0 ? 'Overall, you’re owed' : net < 0 ? 'Overall, you owe' : 'You’re all square'}
        </Text>
        <View style={{ backgroundColor: c.surface, alignSelf: 'flex-start', borderRadius: radius.lg, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
          <CountUpAmount minor={net} currency={main} />
        </View>
        <View
          accessible
          accessibilityLabel={`${Math.round(share * 100)} percent of open balances is owed to you`}
          style={{ height: 6, borderRadius: 3, backgroundColor: c.debt, overflow: 'hidden', marginTop: space.xs, opacity: owed || owe ? 1 : 0.35 }}
        >
          <View style={{ width: `${share * 100}%`, height: '100%', backgroundColor: c.credit }} />
        </View>
        <View style={{ flexDirection: 'row', gap: space.lg, flexWrap: 'wrap' }}>
          <Text variant="caption" tone="onPrimary">
            Owed to you {formatSigned(owed, main)}
          </Text>
          <Text variant="caption" tone="onPrimary">
            You owe {formatSigned(Math.abs(owe), main)}
          </Text>
        </View>
        {converted ? (
          <Text variant="caption" tone="onPrimary" style={{ opacity: 0.85 }}>
            About, at current rates
          </Text>
        ) : others.length ? (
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
    <Animated.View entering={motion(FadeInDown.delay(80 + i * 50).springify().damping(16), reduceMotion)} style={{ flex: 1 }}>
      <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ backgroundColor: c.surface, borderRadius: radius.lg, paddingVertical: space.md, alignItems: 'center', gap: space.xs }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
        <Text variant="caption" numberOfLines={1}>
          {label}
        </Text>
      </PressableScale>
    </Animated.View>
  );
}

function AttentionChip({ label, tone, onPress }: { label: string; tone: 'credit' | 'debt'; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: tone === 'credit' ? c.creditSoft : c.debtSoft, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.sm }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone === 'credit' ? c.credit : c.debt }} />
      <Text variant="label" tone={tone}>
        {label}
      </Text>
      <ChevronRight size={14} color={tone === 'credit' ? c.credit : c.debt} />
    </PressableScale>
  );
}

function SeeAll({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel="See all" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: space.xs, paddingLeft: space.sm }}>
      <Text variant="label" tone="primary">
        See all
      </Text>
      <ChevronRight size={15} color={c.primary} />
    </PressableScale>
  );
}

interface Recent {
  id: string;
  title: string;
  subtitle: string;
  ts: number;
  icon: React.ReactNode;
  amount: number;
  currency: string;
  to: string;
}

function recentActivity(data: AppData, color: string): Recent[] {
  const items: Recent[] = [];
  for (const t of data.transactions) {
    if (t.deletedAt) continue;
    const friend = data.friends.find((f) => f.id === t.friendId);
    if (!friend) continue;
    items.push({
      id: t.id,
      title: friend.name,
      subtitle: t.type === 'give' ? 'You paid' : t.type === 'receive' ? 'You received' : 'Settlement',
      ts: t.updatedAt,
      icon: t.type === 'settlement' ? <HandCoins size={18} color={color} /> : <ArrowLeftRight size={18} color={color} />,
      amount: t.amountMinor,
      currency: t.currency,
      to: `/friend/${friend.id}`,
    });
  }
  for (const e of data.expenses) {
    if (e.deletedAt) continue;
    const group = data.groups.find((g) => g.id === e.groupId);
    if (!group) continue;
    items.push({
      id: e.id,
      title: e.title || getCategory(e.category).label,
      subtitle: `${group.name} · ${humaneDate(e.occurredOn)}`,
      ts: e.updatedAt,
      icon: <CategoryIcon category={e.category} size={18} color={color} />,
      amount: e.amountMinor,
      currency: e.currency,
      to: `/expense/${e.id}`,
    });
  }
  return items.sort((a, b) => b.ts - a.ts).slice(0, 8);
}

function RecentRow({ item }: { item: Recent }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.subtitle}`}
      onPress={() => router.push(item.to as never)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>{item.icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {item.title}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {item.subtitle} · {relativeTime(item.ts)}
        </Text>
      </View>
      <Amount minor={item.amount} currency={item.currency} />
    </PressableScale>
  );
}

function MiniBar({ label, value, max, currency, tone }: { label: string; value: number; max: number; currency: string; tone: 'credit' | 'debt' }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="caption" tone="muted">
          {label}
        </Text>
        <Amount minor={value} currency={currency} variant="caption" />
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.muted, overflow: 'hidden' }}>
        <View style={{ width: `${(value / max) * 100}%`, height: '100%', backgroundColor: tone === 'credit' ? c.credit : c.debt, borderRadius: 3 }} />
      </View>
    </View>
  );
}

function MonthInsights({ data }: { data: AppData }) {
  const { c } = useTheme();
  const { defaultCurrency: currency, rates } = useSettings();
  const [open, setOpen] = useState(false);
  const month = new Date().toISOString().slice(0, 7);
  const stats = useMemo(() => {
    const inMonth = data.expenses.filter((e) => !e.deletedAt && e.type === 'expense' && e.occurredOn.startsWith(month));
    // Convert each amount first: never add up minor units across currencies.
    const spend: Record<string, number> = {};
    const byCat = new Map<string, number>();
    for (const e of inMonth) {
      spend[e.currency] = (spend[e.currency] ?? 0) + e.amountMinor;
      const key = e.category ?? 'other';
      byCat.set(key, (byCat.get(key) ?? 0) + convertMapTo({ [e.currency]: e.amountMinor }, currency, rates).total);
    }
    const top = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
    const given: Record<string, number> = {};
    const received: Record<string, number> = {};
    for (const t of data.transactions) {
      if (t.deletedAt || !t.occurredOn.startsWith(month)) continue;
      if (t.type === 'give') given[t.currency] = (given[t.currency] ?? 0) + t.amountMinor;
      else if (t.type === 'receive') received[t.currency] = (received[t.currency] ?? 0) + t.amountMinor;
    }
    return {
      count: inMonth.length,
      total: convertMapTo(spend, currency, rates).total,
      top: top ? { key: top[0], amount: top[1] } : null,
      given: convertMapTo(given, currency, rates).total,
      received: convertMapTo(received, currency, rates).total,
    };
  }, [data, month, currency, rates]);
  if (stats.count === 0 && stats.given === 0 && stats.received === 0) return null;
  const max = Math.max(1, stats.given, stats.received);
  return (
    <View style={{ gap: space.sm }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="This month"
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm }}
      >
        <TrendingUp size={16} color={c.primary} />
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          This month
        </Text>
        <ChevronRight size={18} color={c.mutedFg} style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }} />
      </PressableScale>
      {open ? (
        <Animated.View entering={FadeInDown.duration(180)} style={{ backgroundColor: c.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md }}>
          <Text variant="caption" tone="muted">
            Approximate. Other currencies are converted at current rates.
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text tone="muted">Spent in groups</Text>
            <Amount minor={stats.total} currency={currency} variant="heading" />
          </View>
          {stats.top ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                <CategoryIcon category={stats.top.key} size={16} color={c.mutedFg} />
                <Text tone="muted">{getCategory(stats.top.key).label}</Text>
              </View>
              <Amount minor={stats.top.amount} currency={currency} />
            </View>
          ) : null}
          <MiniBar label="Given" value={stats.given} max={max} currency={currency} tone="debt" />
          <MiniBar label="Received" value={stats.received} max={max} currency={currency} tone="credit" />
        </Animated.View>
      ) : null}
    </View>
  );
}

export default function Home() {
  const data = useAppData();
  const { c } = useTheme();
  const { displayName, defaultCurrency, rates, showInsights, showNeedsAttention } = useSettings();
  const quick = useQuickAdd((s) => s.open);
  const [seeding, setSeeding] = useState(false);

  const people = useMemo(() => (data ? allPeopleBalances(data) : []), [data]);
  const rank = (m: Record<string, number>) => convertMapTo(m, defaultCurrency, rates).total;
  const oweMe = people.filter((p) => Object.values(p.net).some((v) => v > 0)).sort((a, b) => rank(b.net) - rank(a.net));
  const iOwe = people.filter((p) => Object.values(p.net).some((v) => v < 0)).sort((a, b) => rank(a.net) - rank(b.net));
  // Someone can be in both lists (different currencies), so de-duplicate.
  const top: typeof people = [];
  for (const p of [...oweMe.slice(0, 3), ...iOwe.slice(0, 2)]) if (!top.some((x) => x.friendId === p.friendId)) top.push(p);
  const recent = useMemo(() => (data ? recentActivity(data, c.primary) : []), [data, c.primary]);
  const empty = data && activeFriends(data).length === 0 && data.groups.filter((g) => !g.deletedAt).length === 0;

  return (
    <Screen
      title={greeting(displayName && displayName !== 'You' ? displayName : '')}
      subtitle={todayLabel()}
      tabPadding
      right={
        <IconButton label="Search" onPress={() => router.push('/search')}>
          <Search size={22} color={c.fg} />
        </IconButton>
      }
    >
      {data ? <Hero /> : <Bone height={170} round={28} />}
      {showNeedsAttention && (oweMe.length > 0 || iOwe.length > 0) ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {oweMe.length ? <AttentionChip tone="credit" label={`${oweMe.length} ${oweMe.length === 1 ? 'person owes' : 'people owe'} you`} onPress={() => router.navigate('/friends')} /> : null}
          {iOwe.length ? <AttentionChip tone="debt" label={`You owe ${iOwe.length} ${iOwe.length === 1 ? 'person' : 'people'}`} onPress={() => router.navigate('/friends')} /> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Quick i={0} label="Transaction" icon={<ArrowLeftRight size={20} color={c.primary} />} onPress={() => quick('pickFriend')} />
        <Quick i={1} label="Expense" icon={<Receipt size={20} color={c.primary} />} onPress={() => quick('pickGroup')} />
        <Quick i={2} label="Friend" icon={<UserPlus size={20} color={c.primary} />} onPress={() => quick('newFriend')} />
        <Quick i={3} label="Group" icon={<UsersRound size={20} color={c.primary} />} onPress={() => quick('newGroup')} />
      </View>
      <AndroidAppCard compact />
      {empty ? (
        <Empty
          icon={<Sparkles size={30} color={c.primary} />}
          title="Nothing to split yet"
          body="Track who owes what, fully offline, no account needed. Start with a friend or a group, or try it with sample data."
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
      ) : null}
      {top.length ? (
        <>
          <SectionLabel right={<SeeAll onPress={() => router.navigate('/friends')} />}>Top balances</SectionLabel>
          {top.map((p, i) => (
            <BalanceRow key={p.friendId} index={i} name={p.name} color={p.color} net={p.net} onPress={() => router.push(`/friend/${p.friendId}`)} />
          ))}
        </>
      ) : data && !empty ? (
        <Text tone="muted" center style={{ marginTop: space.sm }}>
          Everyone’s settled up.
        </Text>
      ) : null}
      {recent.length ? (
        <>
          <SectionLabel right={<SeeAll onPress={() => router.navigate('/activity')} />}>Recent activity</SectionLabel>
          {recent.map((r) => (
            <RecentRow key={r.id} item={r} />
          ))}
        </>
      ) : null}
      {!data ? <ListSkeleton rows={3} /> : null}
      {showInsights && data ? <MonthInsights data={data} /> : null}
    </Screen>
  );
}
