import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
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
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Confetti } from '@/ui/Confetti';
import { ChartPie, History, Plus, Receipt, Scale, Settings2, Trash2, type LucideIcon } from '@/ui/Icon';
import { BalanceLines } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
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
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.muted, borderRadius: radius.pill, padding: 4 }}>
      {TABS.map((t) => {
        const on = t.value === value;
        const Icon = t.icon;
        return (
          <PressableScale
            key={t.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            onPress={() => {
              if (!on) haptic.tap();
              onChange(t.value);
            }}
            style={{ flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? c.surface : 'transparent', paddingVertical: 4 }}
          >
            <Icon size={17} color={on ? c.primary : c.mutedFg} />
            <Text variant="caption" style={{ color: on ? c.fg : c.mutedFg, fontSize: 11 }} numberOfLines={1}>
              {t.label}
            </Text>
          </PressableScale>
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
  const owes = Object.values(yours).some((v) => v < 0);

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
        <Animated.View entering={motion(ZoomIn.springify().damping(14), reduceMotion)} style={{ backgroundColor: owes ? c.debtSoft : Object.keys(yours).length ? c.creditSoft : c.surface, borderRadius: radius.xl, padding: space.lg, gap: space.xs }}>
          <Text tone="muted">{Object.keys(yours).length === 0 ? 'You’re square in this group' : owes && !Object.values(yours).some((v) => v > 0) ? 'You owe' : !owes ? 'You get back' : 'Your balance'}</Text>
          <BalanceLines map={yours} variant="title" align="left" emptyLabel="" />
        </Animated.View>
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
        <Animated.View entering={motion(ZoomIn.springify().damping(14), reduceMotion)} style={{ position: 'absolute', right: space.lg, bottom: insets.bottom + space.lg }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Add expense"
            onPress={() => setAdding(true)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 56, paddingHorizontal: 20, borderRadius: 28, backgroundColor: c.primary, shadowColor: c.shadow, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}
          >
            <Plus size={22} color={c.primaryFg} />
            <Text variant="bodyStrong" tone="onPrimary">
              Add expense
            </Text>
          </PressableScale>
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
