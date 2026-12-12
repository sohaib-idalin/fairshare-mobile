import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { addExpense } from '@/data/repos';
import { groupMemberNets, groupPairwise, nonZero } from '@/domain/balance';
import { simplifyDebts } from '@/domain/simplify';
import type { Expense, Group, GroupMember } from '@/domain/types';
import { todayISO } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Empty } from '@/ui/Empty';
import { haptic } from '@/ui/haptics';
import { sfx } from '@/ui/sound';
import { ArrowRight, Check, HandCoins, Scale } from '@/ui/Icon';
import { SwitchRow } from '@/ui/Inputs';
import { Amount, BalanceLines } from '@/ui/Money';
import { SectionLabel } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { enter, layout } from '../rows';
import type { SettleInit } from './SettleSheet';

const mag = (m: Record<string, number>) => Object.values(m).reduce((s, v) => s + Math.abs(v), 0);
const nameOf = (m: GroupMember | undefined) => (!m ? 'Someone' : m.kind === 'you' ? 'You' : m.displayName);

/** Each member's balance, and the fewest payments that would square everyone. */
export function BalancesTab({ group, members, expenses, onSettle, onCelebrate }: { group: Group; members: GroupMember[]; expenses: Expense[]; onSettle: (init: SettleInit | null) => void; onCelebrate: () => void }) {
  const { c, reduceMotion } = useTheme();
  const [simplify, setSimplify] = useState(true);
  const [busy, setBusy] = useState(false);
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const nets = useMemo(() => groupMemberNets(expenses), [expenses]);
  const rows = useMemo(() => members.map((m) => ({ member: m, net: nonZero(nets[m.id] ?? {}) })).sort((a, b) => mag(b.net) - mag(a.net)), [members, nets]);
  const plan = useMemo(() => {
    if (!simplify) return groupPairwise(expenses).map((p) => ({ from: p.debtor, to: p.creditor, amount: p.amount, currency: p.currency }));
    const currencies = new Set<string>();
    for (const m of Object.values(nets)) for (const k of Object.keys(m)) currencies.add(k);
    const out: { from: string; to: string; amount: number; currency: string }[] = [];
    for (const cur of currencies) {
      const map: Record<string, number> = {};
      for (const m of members) {
        const v = nets[m.id]?.[cur] ?? 0;
        if (v) map[m.id] = v;
      }
      const sum = Object.values(map).reduce((a, b) => a + b, 0);
      if (sum !== 0 || !Object.keys(map).length) continue;
      for (const t of simplifyDebts(map)) out.push({ ...t, currency: cur });
    }
    return out;
  }, [simplify, nets, members, expenses]);

  if (expenses.length === 0) return <Empty icon={<Scale size={30} color={c.primary} />} title="No balances yet" body="Add an expense to see who owes whom." />;

  const settleAll = async () => {
    if (!(await confirm({ title: `Record all ${plan.length} payments?`, message: 'Do this once everyone has really paid. Each one shows up as a payment you can delete later.', confirmLabel: 'Record all' }))) return;
    setBusy(true);
    try {
      for (const s of plan) {
        await addExpense({ groupId: group.id, type: 'transfer', title: 'Settlement', occurredOn: todayISO(), currency: s.currency, amountMinor: s.amount, splitMethod: 'exact', payers: [{ memberId: s.from, amountMinor: s.amount }], splits: [{ memberId: s.to, shareMinor: s.amount }] });
      }
      haptic.success();
      sfx.success();
      onCelebrate();
      toast(`Recorded ${plan.length} payments. Everyone’s square.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <SectionLabel>Everyone’s balance</SectionLabel>
      <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <Animated.View key={r.member.id} entering={enter(i, reduceMotion)} layout={layout} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: c.border, backgroundColor: r.member.kind === 'you' ? c.primarySoft : 'transparent' }}>
            <Avatar name={r.member.displayName} size={36} />
            <Text style={{ flex: 1 }} numberOfLines={1}>
              {nameOf(r.member)}
            </Text>
            <BalanceLines map={r.net} variant="bodyStrong" emptyLabel="Square" />
          </Animated.View>
        ))}
      </View>

      <SectionLabel>{simplify ? 'Fewest payments' : 'Who owes whom'}</SectionLabel>
      <SwitchRow label="Simplify debts" hint="Combines debts so fewer payments are needed. Nobody pays more in total." value={simplify} onChange={setSimplify} />
      {plan.length === 0 ? (
        <View style={{ backgroundColor: c.creditSoft, borderRadius: radius.lg, padding: space.lg, alignItems: 'center' }}>
          <Text variant="bodyStrong" tone="credit">
            Everyone’s square
          </Text>
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          {plan.map((t, i) => (
            <Animated.View key={`${t.from}-${t.to}-${t.currency}`} entering={enter(i, reduceMotion)} layout={layout} style={{ backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md, gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Avatar name={byId.get(t.from)?.displayName ?? '?'} size={30} />
                <ArrowRight size={16} color={c.mutedFg} />
                <Avatar name={byId.get(t.to)?.displayName ?? '?'} size={30} />
                <Text style={{ flex: 1 }} numberOfLines={2}>
                  {nameOf(byId.get(t.from))} pays {nameOf(byId.get(t.to))}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Amount minor={t.amount} currency={t.currency} variant="heading" />
                <Button label="Record" kind="tonal" size="sm" onPress={() => onSettle({ from: t.from, to: t.to, amountMinor: t.amount, currency: t.currency })} />
              </View>
            </Animated.View>
          ))}
          {plan.length > 1 ? <Button label={`Record all ${plan.length}`} icon={<Check size={16} color={c.primaryFg} />} onPress={() => void settleAll()} busy={busy} /> : null}
          <Text variant="caption" tone="muted">
            Recording a payment adds it like any other entry. It never changes past expenses.
          </Text>
        </View>
      )}
      <Button label="Record a different payment" kind="outline" icon={<HandCoins size={16} color={c.fg} />} onPress={() => onSettle(null)} />
    </View>
  );
}
