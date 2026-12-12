import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { db } from '@/data/db';
import { deleteExpense, restoreExpense } from '@/data/repos';
import { useLiveQuery } from '@/data/useData';
import type { Expense, GroupMember } from '@/domain/types';
import { getCategory } from '@/shared/lib/categories';
import { dayLabel } from '@/shared/lib/dates';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Empty } from '@/ui/Empty';
import { ArrowRight, CategoryIcon, Handshake, Paperclip, Receipt } from '@/ui/Icon';
import { Amount } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { SelectCheck, type MultiSelect } from '@/ui/SelectionBar';
import { SwipeRow } from '@/ui/SwipeRow';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { enter, layout } from '../rows';
import { applyExpenseFilters, attachmentOwnerSet, EMPTY_FILTERS, ExpenseFilters, filtersActive, type ExpenseFilterState } from './ExpenseFilters';

const PAGE = 60;

function Faces({ names, max }: { names: string[]; max: number }) {
  const { c } = useTheme();
  const shown = names.slice(0, max);
  return (
    <View style={{ flexDirection: 'row' }}>
      {shown.map((n, i) => (
        <View key={`${n}-${i}`} style={{ marginLeft: i ? -6 : 0, borderRadius: 10, borderWidth: 1.5, borderColor: c.surface }}>
          <Avatar name={n} size={18} />
        </View>
      ))}
      {names.length > max ? (
        <Text variant="caption" tone="muted" style={{ marginLeft: 3 }}>
          +{names.length - max}
        </Text>
      ) : null}
    </View>
  );
}

/** The group's expenses by day, with search, filters, swipe to edit or delete, and long-press to pick several. */
export function ExpensesTab({ expenses, members, youId, onOpen, onEdit, onAdd, sel }: { expenses: Expense[]; members: GroupMember[]; youId: string; onOpen: (e: Expense) => void; onEdit: (e: Expense) => void; onAdd: () => void; sel: MultiSelect }) {
  const { c, reduceMotion } = useTheme();
  const compact = useSettings((s) => s.density === 'compact');
  const [filters, setFilters] = useState<ExpenseFilterState>(EMPTY_FILTERS);
  const [limit, setLimit] = useState(PAGE);
  const owners = useLiveQuery(() => db.attachments.where('ownerType').equals('expense').toArray(), []);
  const withReceipt = useMemo(() => attachmentOwnerSet(owners), [owners]);
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const nameOf = (id: string) => {
    const m = byId.get(id);
    return !m ? '' : m.kind === 'you' ? 'You' : m.displayName;
  };
  const filtered = useMemo(() => applyExpenseFilters(expenses, filters, withReceipt, nameOf), [expenses, filters, withReceipt, byId]); // eslint-disable-line react-hooks/exhaustive-deps
  const categoriesInUse = useMemo(() => [...new Set(expenses.map((e) => e.category).filter((x): x is string => !!x))], [expenses]);

  if (expenses.length === 0) {
    return <Empty icon={<Receipt size={30} color={c.primary} />} title="No expenses yet" body="Add the first one: who paid and how to split it." action={<Button label="Add expense" onPress={onAdd} />} />;
  }

  const visible = filtered.slice(0, limit);
  const days: { day: string; items: Expense[] }[] = [];
  for (const e of visible) {
    const d = dayLabel(e.occurredOn);
    const last = days[days.length - 1];
    if (last && last.day === d) last.items.push(e);
    else days.push({ day: d, items: [e] });
  }

  let i = 0;
  return (
    <View style={{ gap: space.md }}>
      <ExpenseFilters value={filters} onChange={(f) => (setFilters(f), setLimit(PAGE))} members={members} categoriesInUse={categoriesInUse} />
      {filtered.length === 0 ? (
        <Empty icon={<Receipt size={30} color={c.primary} />} title="Nothing matches" body="No expense in this group fits those filters." action={<Button label="Clear filters" kind="tonal" onPress={() => setFilters(EMPTY_FILTERS)} />} />
      ) : null}
      {filtersActive(filters) && filtered.length ? (
        <Text variant="caption" tone="muted">
          {filtered.length} {filtered.length === 1 ? 'match' : 'matches'}
        </Text>
      ) : null}
      {days.map((grp) => (
        <View key={grp.day} style={{ gap: space.sm }}>
          <Text variant="label" tone="muted" accessibilityRole="header" style={{ paddingHorizontal: space.xs }}>
            {grp.day}
          </Text>
          {grp.items.map((e) => {
            const idx = i++;
            const transfer = e.type === 'transfer';
            const income = e.type === 'income';
            const youPaid = e.payers.find((p) => p.memberId === youId)?.amountMinor ?? 0;
            const yourShare = e.splits.find((s) => s.memberId === youId)?.shareMinor ?? 0;
            const yourNet = (income ? -1 : 1) * (youPaid - yourShare);
            const picked = sel.has(e.id);
            const title = e.title || (transfer ? 'Settlement' : getCategory(e.category).label);
            const sub = transfer ? `${nameOf(e.payers[0]?.memberId ?? '')} paid ${nameOf(e.splits[0]?.memberId ?? '')}` : yourNet === 0 ? 'You’re not in this one' : yourNet > 0 ? 'You get back' : 'Your share';
            return (
              <Animated.View key={e.id} entering={enter(idx, reduceMotion)} layout={layout}>
                <SwipeRow
                  disabled={sel.active}
                  onEdit={transfer ? undefined : () => onEdit(e)}
                  onDelete={() => {
                    void deleteExpense(e.id);
                    toast('Expense deleted', { label: 'Undo', run: () => void restoreExpense(e.id) });
                  }}
                >
                  <PressableScale
                    onPress={() => (sel.active ? sel.toggle(e.id) : onOpen(e))}
                    onLongPress={() => (sel.active ? sel.toggle(e.id) : sel.start(e.id))}
                    accessibilityLabel={`${title}, ${sub}`}
                    accessibilityHint={sel.active ? 'Tap to pick or unpick' : 'Opens the details. Long press to pick several.'}
                    accessibilityState={sel.active ? { selected: picked } : {}}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: compact ? space.xs + 2 : space.md, borderWidth: 2, borderColor: picked ? c.primary : 'transparent' }}
                  >
                    {sel.active ? <SelectCheck selected={picked} /> : null}
                    <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: transfer ? c.primarySoft : income ? c.creditSoft : c.muted, alignItems: 'center', justifyContent: 'center' }}>
                      {transfer ? <Handshake size={20} color={c.primary} /> : <CategoryIcon category={e.category} color={income ? c.credit : c.fg} />}
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                          {title}
                        </Text>
                        {withReceipt.has(e.id) ? <Paperclip size={13} color={c.mutedFg} /> : null}
                        {income ? (
                          <Text variant="caption" tone="credit">
                            Refund
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Faces names={e.payers.map((p) => byId.get(p.memberId)?.displayName ?? '?')} max={3} />
                        <ArrowRight size={11} color={c.mutedFg} />
                        <Faces names={e.splits.map((s) => byId.get(s.memberId)?.displayName ?? '?')} max={4} />
                        <Text variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1, marginLeft: 4 }}>
                          {sub}
                        </Text>
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Amount minor={e.amountMinor} currency={e.currency} />
                      {!transfer && yourNet !== 0 ? <Amount minor={yourNet} currency={e.currency} signed showPlus variant="caption" /> : null}
                    </View>
                  </PressableScale>
                </SwipeRow>
              </Animated.View>
            );
          })}
        </View>
      ))}
      {filtered.length > limit ? <Button label={`Show ${Math.min(PAGE, filtered.length - limit)} more`} kind="ghost" onPress={() => setLimit((l) => l + PAGE)} /> : null}
    </View>
  );
}
