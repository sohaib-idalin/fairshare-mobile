import { motion } from '@/ui/motion';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { addExpense, deleteExpense, restoreExpense } from '@/data/repos';
import { groupExpenses, groupMembers, memberNetRows, yourGroupNet } from '@/data/select';
import { useAppData } from '@/data/useData';
import { groupSettlePlan, type SettleTransfer } from '@/domain/balance';
import { formatMinor } from '@/domain/money';
import type { Expense, GroupMember } from '@/domain/types';
import { dayLabel, todayISO } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Confetti } from '@/ui/Confetti';
import { ArrowRight, CategoryIcon, Handshake, Plus } from '@/ui/Icon';
import { Amount, BalanceLines } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { Screen, SectionLabel } from '@/ui/Screen';
import { SwipeRow } from '@/ui/SwipeRow';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { toast } from '@/ui/Toast';
import { ExpenseSheet } from '@/features/GroupSheets';
import { enter, layout } from '@/features/rows';

const nameOf = (m: GroupMember | undefined) => (!m ? 'Someone' : m.kind === 'you' ? 'You' : m.displayName);

function confirm(message: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(message)) onYes();
    return;
  }
  Alert.alert(message, undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Record it', onPress: onYes },
  ]);
}

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAppData();
  const { c, reduceMotion } = useTheme();
  const [adding, setAdding] = useState(false);
  const [party, setParty] = useState(0);
  const group = data?.groups.find((g) => g.id === id && !g.deletedAt);
  if (!data) return null;
  if (!group) {
    return (
      <Screen title="Not found" back tabPadding={false}>
        <Text tone="muted">This group was removed.</Text>
      </Screen>
    );
  }
  const members = groupMembers(data, group.id);
  const byId = new Map(members.map((m) => [m.id, m]));
  const expenses = groupExpenses(data, group.id);
  const yours = yourGroupNet(data, group.id);
  const plan = groupSettlePlan(expenses);
  const rows = memberNetRows(data, group.id);
  const total = expenses.filter((e) => e.type === 'expense' && e.currency === group.currency).reduce((s, e) => s + e.amountMinor, 0);

  const record = (t: SettleTransfer) =>
    confirm(`${nameOf(byId.get(t.from))} paid ${nameOf(byId.get(t.to))} ${formatMinor(t.amount, t.currency)}?`, async () => {
      await addExpense({
        groupId: group.id,
        type: 'transfer',
        title: 'Settlement',
        occurredOn: todayISO(),
        currency: t.currency,
        amountMinor: t.amount,
        splitMethod: 'exact',
        payers: [{ memberId: t.from, amountMinor: t.amount }],
        splits: [{ memberId: t.to, shareMinor: t.amount }],
      });
      haptic.success();
      setParty((n) => n + 1);
      toast('Payment recorded');
    });

  const line = (e: Expense) => {
    if (e.type === 'transfer') return `${nameOf(byId.get(e.payers[0]?.memberId ?? ''))} paid ${nameOf(byId.get(e.splits[0]?.memberId ?? ''))}`;
    const payer = e.payers.length === 1 ? nameOf(byId.get(e.payers[0]!.memberId)) : `${e.payers.length} people`;
    return `${payer} paid · ${dayLabel(e.occurredOn)}`;
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen title={`${group.emoji ? `${group.emoji} ` : ''}${group.name}`} subtitle={`${members.length} people · ${formatMinor(total, group.currency)} spent`} back tabPadding={false}>
        <Animated.View entering={motion(ZoomIn.springify().damping(14), reduceMotion)} style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space.lg, gap: space.xs }}>
          <Text tone="muted">{Object.keys(yours).length === 0 ? 'You’re square in this group' : Object.values(yours).some((v) => v > 0) ? 'You get back' : 'You owe'}</Text>
          <BalanceLines map={yours} variant="title" align="left" emptyLabel="" />
        </Animated.View>
        <Button label="Add expense" icon={<Plus size={18} color={c.primaryFg} />} onPress={() => setAdding(true)} size="lg" />

        {plan.length ? <SectionLabel>To settle up</SectionLabel> : null}
        {plan.map((t, i) => (
          <Animated.View key={`${t.from}-${t.to}-${t.currency}`} entering={enter(i, reduceMotion)} layout={layout}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}>
              <Avatar name={nameOf(byId.get(t.from))} size={32} />
              <ArrowRight size={16} color={c.mutedFg} />
              <Avatar name={nameOf(byId.get(t.to))} size={32} />
              <Text style={{ flex: 1 }} numberOfLines={2}>
                {nameOf(byId.get(t.from))} pays {nameOf(byId.get(t.to))}
              </Text>
              <Amount minor={t.amount} currency={t.currency} />
              <PressableScale accessibilityLabel={`Record ${nameOf(byId.get(t.from))} paying ${nameOf(byId.get(t.to))}`} onPress={() => record(t)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.creditSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Handshake size={18} color={c.credit} />
              </PressableScale>
            </View>
          </Animated.View>
        ))}

        <SectionLabel>Balances</SectionLabel>
        {rows.map((r, i) => (
          <Animated.View key={r.member.id} entering={enter(i, reduceMotion)} layout={layout} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xs }}>
            <Avatar name={nameOf(r.member)} size={36} />
            <Text style={{ flex: 1 }}>{nameOf(r.member)}</Text>
            <BalanceLines map={r.net} variant="body" />
          </Animated.View>
        ))}

        <SectionLabel>Expenses</SectionLabel>
        {expenses.length === 0 ? <Text tone="muted">No expenses yet. Add the first one above.</Text> : null}
        {expenses.map((e, i) => (
          <Animated.View key={e.id} entering={enter(i, reduceMotion)} layout={layout}>
            <SwipeRow
              onDelete={() => {
                void deleteExpense(e.id);
                toast('Deleted', { label: 'Undo', run: () => void restoreExpense(e.id) });
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: e.type === 'transfer' ? c.creditSoft : c.muted, alignItems: 'center', justifyContent: 'center' }}>
                  {e.type === 'transfer' ? <Handshake size={20} color={c.credit} /> : <CategoryIcon category={e.category} color={c.fg} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {e.title || (e.type === 'transfer' ? 'Settlement' : 'Expense')}
                  </Text>
                  <Text variant="caption" tone="muted" numberOfLines={1}>
                    {line(e)}
                  </Text>
                </View>
                <Amount minor={e.amountMinor} currency={e.currency} />
              </View>
            </SwipeRow>
          </Animated.View>
        ))}
      </Screen>
      <ExpenseSheet visible={adding} onClose={() => setAdding(false)} group={group} />
      <Confetti run={party} />
    </View>
  );
}
