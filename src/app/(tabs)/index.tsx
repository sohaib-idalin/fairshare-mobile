import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { seedDemo } from '@/data/dataio';
import { activeFriends, allPeopleBalances, overallTotals } from '@/data/select';
import type { AppData } from '@/data/useData';
import { useAppData } from '@/data/useData';
import { formatMinor } from '@/domain/money';
import { convertMapTo } from '@/domain/rates';
import { getCategory } from '@/shared/lib/categories';
import { humaneDate } from '@/shared/lib/dates';
import { greeting, todayLabel } from '@/shared/lib/greeting';
import { cn } from '@/lib/cn';
import { useSettings } from '@/state/settings';
import { errorText } from '@/features/settings/ui';
import { useTheme } from '@/theme/theme';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconCircle, Row } from '@/components/ui/row';
import { SectionHeading } from '@/components/ui/section';
import { Text } from '@/components/ui/text';
import { Empty } from '@/ui/Empty';
import { ArrowLeftRight, CategoryIcon, ChevronRight, HandCoins, Receipt, Search, Sparkles, TrendingUp, UserPlus, UsersRound, Wallet } from '@/ui/Icon';
import { formatSigned } from '@/ui/Money';
import { IconButton, Screen } from '@/ui/Screen';
import { Bone, ListSkeleton } from '@/ui/Skeleton';
import { toast } from '@/ui/Toast';
import { AndroidAppCard } from '@/features/AndroidApp';
import { useQuickAdd } from '@/features/quickadd';

function Money({ minor, currency, className, signed = true }: { minor: number; currency: string; className?: string; signed?: boolean }) {
  const round = useSettings((s) => s.roundBalances);
  const v = round ? Math.round(minor / 100) * 100 : minor;
  const tone = !signed ? 'text-fg' : v > 0 ? 'text-credit' : v < 0 ? 'text-debt' : 'text-muted-fg';
  return (
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} className={cn('font-semibold', tone, className)} style={{ fontVariant: ['tabular-nums'] }}>
      {signed ? formatSigned(v, currency) : formatMinor(v, currency)}
    </Text>
  );
}

/** The overall balance, as on the web app: a soft tinted panel, the figure in the money colour. */
function Hero() {
  const data = useAppData();
  const { defaultCurrency, convertTotals, rates } = useSettings();
  if (!data) return null;
  const t = overallTotals(data);
  const netEntries = Object.entries(t.net).filter(([, v]) => v !== 0);
  const converted = convertMapTo(t.net, defaultCurrency, rates);
  const hasForeign = netEntries.length > 1 || (netEntries[0]?.[0] ?? defaultCurrency) !== defaultCurrency;
  const owedTotal = convertMapTo(t.owed, defaultCurrency, rates).total;
  const oweTotal = Math.abs(convertMapTo(t.owe, defaultCurrency, rates).total);
  const list = (m: Record<string, number>) =>
    Object.entries(m).filter(([, v]) => v !== 0).map(([cur, v]) => formatMinor(Math.abs(v), cur, undefined, { signDisplay: 'never' })).join(' · ');
  const caption = (minor: number) => (minor > 0 ? 'in your favour' : minor < 0 ? 'you owe overall' : '');
  return (
    <View accessibilityLabel="Overall balance" className="overflow-hidden rounded-xl border border-primary/15 bg-primary-soft/30 p-5">
      <Text className="text-label font-semibold text-primary">Overall balance</Text>
      {netEntries.length === 0 ? (
        <Text className="mt-1 text-3xl font-extrabold text-muted-fg">All settled up</Text>
      ) : convertTotals ? (
        <View className="mt-1">
          <View className="flex-row items-baseline gap-2">
            {hasForeign ? <Text className="text-2xl font-bold text-muted-fg">≈</Text> : null}
            <Money minor={converted.total} currency={defaultCurrency} className="text-4xl font-extrabold leading-[44px]" />
          </View>
          {caption(converted.total) ? <Text className="mt-0.5 text-sm text-muted-fg">{caption(converted.total)}</Text> : null}
          {hasForeign ? (
            <View className="mt-1 flex-row flex-wrap gap-x-3">
              {netEntries.map(([cur, v]) => (
                <Money key={cur} minor={v} currency={cur} className="text-xs" />
              ))}
            </View>
          ) : null}
        </View>
      ) : (
        <View className="mt-1 gap-1">
          {netEntries.map(([cur, v]) => (
            <View key={cur}>
              <Money minor={v} currency={cur} className="text-4xl font-extrabold leading-[44px]" />
              {caption(v) ? <Text className="mt-0.5 text-sm text-muted-fg">{caption(v)}</Text> : null}
            </View>
          ))}
        </View>
      )}
      <BalanceMeter owed={owedTotal} owe={oweTotal} />
      <View className="mt-3 flex-row gap-2">
        {[
          { label: 'Owed to you', value: list(t.owed), tone: list(t.owed) ? 'text-credit' : 'text-muted-fg' },
          { label: 'You owe', value: list(t.owe), tone: list(t.owe) ? 'text-debt' : 'text-muted-fg' },
        ].map((x) => (
          <Pressable
            key={x.label}
            accessibilityRole="button"
            accessibilityLabel={`${x.label} ${x.value || 'nothing'}`}
            onPress={() => router.navigate('/friends')}
            className="min-w-0 flex-1 rounded-lg bg-surface/70 p-3 active:bg-surface"
          >
            <Text className="text-[13px] font-medium text-muted-fg">{x.label}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} className={cn('mt-0.5 font-bold', x.tone)}>
              {x.value || 'Nothing'}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Green for what you're owed, red for what you owe, side by side. */
function BalanceMeter({ owed, owe }: { owed: number; owe: number }) {
  const total = owed + owe;
  if (total <= 0) return <View className="mt-4 h-1.5 rounded-full bg-muted" />;
  const share = owed / total;
  return (
    <View
      accessible
      accessibilityLabel={`${Math.round(share * 100)}% of what's outstanding is owed to you`}
      className="mt-4 h-1.5 flex-row gap-1"
    >
      {owed > 0 ? <View className="h-full rounded-full bg-credit" style={{ flex: share }} /> : null}
      {owe > 0 ? <View className="h-full rounded-full bg-debt" style={{ flex: 1 - share }} /> : null}
    </View>
  );
}

/** A compact tile: an icon over a one-word label. */
function QuickAction({ icon, label, title, onPress }: { icon: React.ReactNode; label: string; title: string; onPress: () => void }) {
  const { scheme } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      android_ripple={{ color: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,20,40,0.06)', foreground: true }}
      className="h-[72px] flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-border bg-surface px-1 active:bg-muted/60"
    >
      <View className="h-8 w-8 items-center justify-center rounded-lg bg-primary-soft">{icon}</View>
      <Text numberOfLines={1} className="text-[11px] leading-[13px] font-medium text-muted-fg">
        {label}
      </Text>
    </Pressable>
  );
}

function AttentionChip({ label, tone, onPress }: { label: string; tone: 'credit' | 'debt'; onPress: () => void }) {
  const { c } = useTheme();
  const col = tone === 'credit' ? c.credit : c.debt;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={cn(
        'min-h-11 flex-row items-center gap-2 rounded-full border px-3.5 py-2',
        tone === 'credit' ? 'border-credit/30 bg-credit-soft' : 'border-debt/30 bg-debt-soft',
      )}
    >
      <Sparkles size={14} color={col} />
      <Text className={cn('text-sm font-medium', tone === 'credit' ? 'text-credit' : 'text-debt')}>{label}</Text>
      <ChevronRight size={14} color={col} />
    </Pressable>
  );
}

interface Recent {
  id: string;
  title: string;
  subtitle: string;
  day: string;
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
      title: t.note?.trim() || friend.name,
      subtitle: `${t.note?.trim() ? `${friend.name} · ` : ''}${t.type === 'give' ? 'You paid' : t.type === 'receive' ? `${friend.name} paid` : 'Settled up'} · ${humaneDate(t.occurredOn)}`,
      day: t.occurredOn,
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
      day: e.occurredOn,
      ts: e.updatedAt,
      icon: <CategoryIcon category={e.category} size={18} color={color} />,
      amount: e.amountMinor,
      currency: e.currency,
      to: `/expense/${e.id}`,
    });
  }
  // Newest by the date it happened, so the dates shown read in order; ties go to the latest edit.
  return items.sort((a, b) => (a.day === b.day ? b.ts - a.ts : a.day < b.day ? 1 : -1)).slice(0, 8);
}

function MiniBar({ label, value, max, currency, tone }: { label: string; value: number; max: number; currency: string; tone: 'credit' | 'debt' }) {
  return (
    <View className="flex-row items-center gap-2">
      <Text className="w-16 text-xs text-muted-fg">{label}</Text>
      <View className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
        <View className={cn('h-full rounded-full', tone === 'credit' ? 'bg-credit' : 'bg-debt')} style={{ width: `${(value / max) * 100}%` }} />
      </View>
      <Text className="w-20 text-right text-xs font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
        {formatMinor(value, currency)}
      </Text>
    </View>
  );
}

/** "This month": collapsed by default so the page stays calm. */
function MonthInsights({ data }: { data: AppData }) {
  const { c } = useTheme();
  const { defaultCurrency: currency, rates } = useSettings();
  const dismissed = useSettings((s) => s.dismissed);
  const set = useSettings((s) => s.set);
  const open = !!dismissed['home.insights.open'];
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
    <View className="mb-5">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => set({ dismissed: { ...dismissed, 'home.insights.open': !open } })}
        className="min-h-11 flex-row items-center gap-2 rounded-lg px-1 py-2 active:bg-muted/40"
      >
        <TrendingUp size={15} color={c.primary} />
        <Text className="flex-1 text-[15px] font-semibold">This month</Text>
        <ChevronRight size={16} color={c.mutedFg} style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }} />
      </Pressable>
      {open ? (
        <Animated.View entering={FadeIn.duration(180)}>
          <Card className="gap-4 p-4">
            <Text className="text-[11px] leading-4 text-muted-fg">Approximate. Amounts in other currencies are converted at the current rates.</Text>
            <View className="flex-row items-center justify-between gap-3">
              <Text className="text-sm text-muted-fg">Spent</Text>
              <Text className="text-lg font-bold">{formatMinor(stats.total, currency)}</Text>
            </View>
            {stats.top ? (
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-row items-center gap-1.5">
                  <CategoryIcon category={stats.top.key} size={15} color={c.mutedFg} />
                  <Text className="text-sm text-muted-fg">{getCategory(stats.top.key).label}</Text>
                </View>
                <Text className="text-sm font-semibold">{formatMinor(stats.top.amount, currency)}</Text>
              </View>
            ) : null}
            <View className="gap-1.5">
              <MiniBar label="Given" value={stats.given} max={max} currency={currency} tone="debt" />
              <MiniBar label="Received" value={stats.received} max={max} currency={currency} tone="credit" />
            </View>
          </Card>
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
      brand
      title={greeting(displayName && displayName !== 'You' ? displayName : '')}
      eyebrow={todayLabel()}
      tabPadding
      right={
        <IconButton label="Search" onPress={() => router.push('/search')}>
          <Search size={22} color={c.fg} />
        </IconButton>
      }
    >
      {!data ? (
        <>
          <Bone height={200} round={28} />
          <ListSkeleton rows={3} />
        </>
      ) : empty ? (
        <>
          <Empty
            icon={<Wallet size={28} color={c.primary} />}
            title="Welcome to FairShare"
            body="Track who owes what, fully offline, no account needed. Start with a friend or a group."
            action={
              <View className="items-center gap-3">
                <View className="flex-row gap-2">
                  <Button onPress={() => quick('newFriend')}>
                    <UserPlus size={16} color={c.primaryFg} />
                    <Text>Add friend</Text>
                  </Button>
                  <Button variant="secondary" onPress={() => quick('newGroup')}>
                    <UsersRound size={16} color={c.fg} />
                    <Text>New group</Text>
                  </Button>
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={seeding}
                  onPress={async () => {
                    setSeeding(true);
                    try {
                      const ids = await seedDemo(displayName || 'You', defaultCurrency);
                      useSettings.getState().set({ demo: ids });
                      toast('Demo data added. You can remove it in Settings.');
                    } catch (e) {
                      toast(errorText(e));
                    } finally {
                      setSeeding(false);
                    }
                  }}
                  className="flex-row items-center gap-1 px-3 py-2"
                >
                  <Sparkles size={14} color={c.mutedFg} />
                  <Text className="text-sm font-medium text-muted-fg">{seeding ? 'Adding…' : 'Try a demo'}</Text>
                </Pressable>
              </View>
            }
          />
          <AndroidAppCard compact />
        </>
      ) : (
        <View>
          <View className="mb-4">
            <Hero />
          </View>
          {showNeedsAttention && (oweMe.length > 0 || iOwe.length > 0) ? (
            <View className="mb-4 flex-row flex-wrap gap-2">
              {oweMe.length ? <AttentionChip tone="credit" label={`${oweMe.length} ${oweMe.length === 1 ? 'person owes' : 'people owe'} you`} onPress={() => router.navigate('/friends')} /> : null}
              {iOwe.length ? <AttentionChip tone="debt" label={`You owe ${iOwe.length} ${iOwe.length === 1 ? 'person' : 'people'}`} onPress={() => router.navigate('/friends')} /> : null}
            </View>
          ) : null}
          <View className="mb-5 flex-row gap-2">
            <QuickAction label="Transaction" title="Add transaction" icon={<ArrowLeftRight size={17} color={c.primary} />} onPress={() => quick('pickFriend')} />
            <QuickAction label="Expense" title="Add expense" icon={<Receipt size={17} color={c.primary} />} onPress={() => quick('pickGroup')} />
            <QuickAction label="Friend" title="New friend" icon={<UserPlus size={17} color={c.primary} />} onPress={() => quick('newFriend')} />
            <QuickAction label="Group" title="New group" icon={<UsersRound size={17} color={c.primary} />} onPress={() => quick('newGroup')} />
          </View>
          <View className="mb-5">
            <AndroidAppCard compact />
          </View>
          {top.length ? (
            <View className="mb-5">
              <SectionHeading title="Top balances" action={{ label: 'See all', onPress: () => router.navigate('/friends') }} />
              <View className="gap-2">
                {top.map((p) => (
                  <Row
                    key={p.friendId}
                    onPress={() => router.push(`/friend/${p.friendId}`)}
                    leading={<Avatar name={p.name} color={p.color} />}
                    title={p.name}
                    trailing={Object.entries(p.net).filter(([, v]) => v !== 0).map(([cur, v]) => (
                      <Money key={cur} minor={v} currency={cur} className="text-sm" />
                    ))}
                  />
                ))}
              </View>
            </View>
          ) : (
            <Text className="mb-5 text-center text-sm text-muted-fg">Everyone’s settled up.</Text>
          )}
          {recent.length ? (
            <View className="mb-5">
              <SectionHeading title="Recent activity" action={{ label: 'See all', onPress: () => router.navigate('/activity') }} />
              <View className="gap-2">
                {recent.map((r) => (
                  <Row
                    key={r.id}
                    onPress={() => router.push(r.to as never)}
                    accessibilityLabel={`${r.title}, ${r.subtitle}`}
                    leading={<IconCircle>{r.icon}</IconCircle>}
                    title={r.title}
                    subtitle={r.subtitle}
                    trailing={<Money minor={r.amount} currency={r.currency} signed={false} className="text-sm" />}
                  />
                ))}
              </View>
            </View>
          ) : null}
          {showInsights ? <MonthInsights data={data} /> : null}
        </View>
      )}
    </Screen>
  );
}
