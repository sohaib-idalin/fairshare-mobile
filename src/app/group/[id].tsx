import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '@/data/db';
import { deleteExpense, restoreExpense } from '@/data/repos';
import { groupExpenses, groupMembers, youMember, yourGroupNet } from '@/data/select';
import { useAppData, useLiveQuery } from '@/data/useData';
import { formatMinor } from '@/domain/money';
import type { Expense } from '@/domain/types';
import { ActivityFeed } from '@/features/activity/ActivityFeed';
import { ExpenseEditor } from '@/features/expense/ExpenseEditor';
import { BalancesTab } from '@/features/group/BalancesTab';
import { ExpensesTab } from '@/features/group/ExpensesTab';
import { GroupSettingsTab } from '@/features/group/GroupSettingsTab';
import { SettleSheet, type SettleInit } from '@/features/group/SettleSheet';
import { StatsTab } from '@/features/group/StatsTab';
import { GroupFormSheet } from '@/features/GroupSheets';
import { GroupSharingCard } from '@/features/cloud/SharingCard';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Confetti } from '@/ui/Confetti';
import { ChartPie, History, Plus, Receipt, Scale, Settings2, Trash2, type LucideIcon } from '@/ui/Icon';
import { BalanceLines } from '@/ui/Money';
import { Avatar } from '@/components/ui/avatar';
import { Text as UIText } from '@/components/ui/text';
import { cn } from '@/lib/cn';
import { Screen } from '@/ui/Screen';
import { SelectionBar, useMultiSelect } from '@/ui/SelectionBar';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { motion } from '@/ui/motion';
import { toast } from '@/ui/Toast';

const TABS = [
  { value: 'expenses', label: 'Expenses', icon: Receipt },
  { value: 'balances', label: 'Balances', icon: Scale },
  { value: 'stats', label: 'Stats', icon: ChartPie },
  { value: 'activity', label: 'Activity', icon: History },
  { value: 'settings', label: 'Settings', icon: Settings2 },
] as const satisfies readonly { value: string; label: string; icon: LucideIcon }[];
type Tab = (typeof TABS)[number]['value'];
const isTab = (v: unknown): v is Tab => TABS.some((t) => t.value === v);

function TabBar({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const { c, reduceMotion } = useTheme();
  const [boxes, setBoxes] = useState<Partial<Record<Tab, { x: number; w: number }>>>({});
  const left = useSharedValue(0);
  const width = useSharedValue(0);
  const box = boxes[value];
  useEffect(() => {
    if (!box) return;
    const cfg = { duration: reduceMotion ? 0 : 280, easing: Easing.bezier(0.2, 0, 0, 1) };
    if (width.value === 0) {
      left.value = box.x;
      width.value = box.w;
    } else {
      left.value = withTiming(box.x, cfg);
      width.value = withTiming(box.w, cfg);
    }
  }, [box, left, width, reduceMotion]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: left.value }], width: width.value, opacity: width.value ? 1 : 0 }));
  return (
    <View accessibilityRole="tablist" className="mb-4 flex-row gap-1 rounded-full bg-muted p-1">
      <Animated.View pointerEvents="none" className="absolute bottom-1 left-0 top-1 rounded-full border border-border/60 bg-surface" style={pill} />
      {TABS.map((t) => {
        const on = t.value === value;
        const Icon = t.icon;
        return (
          <Pressable
            key={t.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            onLayout={(e) => {
              const { x, width: w } = e.nativeEvent.layout;
              setBoxes((prev) => (prev[t.value]?.x === x && prev[t.value]?.w === w ? prev : { ...prev, [t.value]: { x, w } }));
            }}
            onPress={() => {
              if (!on) haptic.tap();
              onChange(t.value);
            }}
            className={cn('min-h-10 flex-row items-center justify-center gap-1.5 rounded-full py-2', on ? 'flex-[2.4] px-3' : 'flex-1 px-2.5')}
          >
            <Icon size={16} color={on ? c.primary : c.mutedFg} />
            {on ? (
              <UIText numberOfLines={1} className="text-sm font-semibold text-primary">
                {t.label}
              </UIText>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function GroupScreen() {
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const data = useAppData();
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>(isTab(tabParam) ? tabParam : 'expenses');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Expense | undefined>(undefined);
  const [settle, setSettle] = useState<SettleInit | null | false>(false);
  const [editGroup, setEditGroup] = useState(false);
  const [party, setParty] = useState(0);
  const sel = useMultiSelect();
  const group = data?.groups.find((g) => g.id === id && !g.deletedAt);
  const members = useMemo(() => (data && group ? groupMembers(data, group.id) : []), [data, group]);
  const expenses = useMemo(() => (data && group ? groupExpenses(data, group.id) : []), [data, group]);
  const activity = useLiveQuery(async () => {
    const prefix = `/groups/${id}`;
    const all = await db.activity.orderBy('ts').reverse().toArray();
    return all.filter((e) => e.link === prefix || e.link?.startsWith(`${prefix}?`) || e.link?.startsWith(`${prefix}/`));
  }, [id]);

  if (!data) return null;
  if (!group) {
    return (
      <Screen title="Not found" back tabPadding={false}>
        <Text tone="muted">This group was removed.</Text>
      </Screen>
    );
  }
  const yours = yourGroupNet(data, group.id);
  const youId = youMember(data, group.id)?.id ?? members[0]?.id ?? '';
  const total = expenses.filter((e) => e.type === 'expense' && e.currency === group.currency).reduce((s, e) => s + e.amountMinor, 0);

  const changeTab = (t: Tab) => {
    sel.clear();
    setTab(t);
    router.setParams({ tab: t === 'expenses' ? undefined : t } as never);
  };

  const bulkDelete = async () => {
    const ids = [...sel.ids];
    if (!ids.length) return;
    if (!(await confirm({ title: `Delete ${ids.length} ${ids.length === 1 ? 'expense' : 'expenses'}?`, message: 'You can undo this, or restore them later from Trash.', confirmLabel: 'Delete', destructive: true }))) return;
    for (const x of ids) await deleteExpense(x);
    sel.clear();
    haptic.medium();
    toast(`Deleted ${ids.length}`, { label: 'Undo', run: () => void Promise.all(ids.map((x) => restoreExpense(x))) });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen title={`${group.emoji ? `${group.emoji} ` : ''}${group.name}`} subtitle={`${members.length} people · ${formatMinor(total, group.currency)} spent${group.archived ? ' · archived' : ''}`} back tabPadding={false}>
        <View accessibilityLabel="Your balance in this group" className="mb-4 flex-row items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary-soft/25 px-4 py-3.5">
          <View className="min-w-0 flex-1">
            <UIText className="text-label font-semibold text-primary">Your balance</UIText>
            <View className="mt-1 items-start">
              {Object.keys(yours).length === 0 ? <UIText className="text-lg font-bold text-muted-fg">You’re settled up</UIText> : <BalanceLines map={yours} variant="label" align="left" emptyLabel="" />}
            </View>
          </View>
          <View className="flex-row">
            {members.slice(0, 4).map((m, i) => (
              <View key={m.id} className="rounded-full border-2 border-bg" style={{ marginLeft: i ? -10 : 0 }}>
                <Avatar name={m.displayName} size={30} />
              </View>
            ))}
            {members.length > 4 ? (
              <View className="h-[34px] w-[34px] items-center justify-center rounded-full border-2 border-bg bg-muted" style={{ marginLeft: -10 }}>
                <UIText className="text-xs font-semibold text-muted-fg">{`+${members.length - 4}`}</UIText>
              </View>
            ) : null}
          </View>
        </View>
        <TabBar value={tab} onChange={changeTab} />
        <Animated.View key={tab} entering={motion(FadeIn.duration(180), reduceMotion)} style={{ gap: space.md, paddingBottom: tab === 'expenses' ? 88 : 0 }}>
          {tab === 'expenses' ? <ExpensesTab expenses={expenses} members={members} youId={youId} onOpen={(e) => router.push({ pathname: '/expense/[id]', params: { id: e.id } })} onEdit={setEditing} onAdd={() => setAdding(true)} sel={sel} /> : null}
          {tab === 'balances' ? <BalancesTab group={group} members={members} expenses={expenses} onSettle={(init) => setSettle(init)} onCelebrate={() => setParty((n) => n + 1)} /> : null}
          {tab === 'stats' ? <StatsTab group={group} members={members} expenses={expenses} /> : null}
          {tab === 'activity' ? activity ? <ActivityFeed entries={activity} emptyBody={`Expenses and payments in ${group.name} show up here.`} /> : null : null}
          {tab === 'settings' ? <GroupSettingsTab group={group} members={members} expenses={expenses} onEdit={() => setEditGroup(true)} sharing={<GroupSharingCard group={group} members={members} />} /> : null}
        </Animated.View>
      </Screen>
      {tab === 'expenses' && !sel.active && expenses.length > 0 ? (
        <Animated.View style={{ position: 'absolute', right: space.lg, bottom: insets.bottom + space.lg }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add expense"
            onPress={() => setAdding(true)}
            android_ripple={{ color: 'rgba(255,255,255,0.18)', foreground: true }}
            className="h-14 flex-row items-center gap-2 overflow-hidden rounded-[18px] bg-primary px-5"
            style={{ shadowColor: c.shadow, shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}
          >
            <Plus size={22} color={c.primaryFg} />
            <UIText className="font-semibold text-primary-fg">Add expense</UIText>
          </Pressable>
        </Animated.View>
      ) : null}
      <SelectionBar sel={sel} total={expenses.length} onSelectAll={() => sel.setAll(expenses.map((e) => e.id))}>
        <Button label="Delete" kind="danger" size="sm" icon={<Trash2 size={15} color={c.debt} />} onPress={() => void bulkDelete()} disabled={sel.count === 0} />
      </SelectionBar>
      <ExpenseEditor visible={adding} onClose={() => setAdding(false)} group={group} />
      <ExpenseEditor visible={!!editing} onClose={() => setEditing(undefined)} group={group} editing={editing} />
      <SettleSheet visible={settle !== false} onClose={() => setSettle(false)} group={group} members={members} initial={settle || null} onDone={() => setParty((n) => n + 1)} />
      <GroupFormSheet visible={editGroup} onClose={() => setEditGroup(false)} editing={group} />
      <Confetti run={party} />
    </View>
  );
}
