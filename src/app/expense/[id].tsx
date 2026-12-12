import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { addExpense, deleteExpense, restoreExpense, type ExpenseInput } from '@/data/repos';
import { groupMembers } from '@/data/select';
import { useAppData } from '@/data/useData';
import { formatMinor } from '@/domain/money';
import type { GroupMember } from '@/domain/types';
import { EditHistory, ExpenseComments } from '@/features/expense/ExpenseExtras';
import { ExpenseEditor } from '@/features/expense/ExpenseEditor';
import { SPLIT_METHODS } from '@/features/expense/SplitEditor';
import { getCategory } from '@/shared/lib/categories';
import { exactDate, todayISO } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { AttachmentGallery } from '@/ui/Attachments';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { haptic } from '@/ui/haptics';
import { CategoryIcon, Copy, Handshake, Pencil, Trash2 } from '@/ui/Icon';
import { formatSigned } from '@/ui/Money';
import { Screen, SectionLabel } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

const nameOf = (m: GroupMember | undefined) => (!m ? 'Someone' : m.kind === 'you' ? 'You' : m.displayName);

/** One expense in full: who paid, each person's share, notes, receipts, comments and changes. */
export default function ExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAppData();
  const { c } = useTheme();
  const [editing, setEditing] = useState(false);
  if (!data) return null;
  const expense = data.expenses.find((e) => e.id === id && !e.deletedAt);
  const group = expense ? data.groups.find((g) => g.id === expense.groupId) : undefined;
  if (!expense || !group) {
    return (
      <Screen title="Not found" back tabPadding={false}>
        <Text tone="muted">This expense was deleted.</Text>
      </Screen>
    );
  }
  const members = groupMembers(data, group.id);
  const byId = new Map(members.map((m) => [m.id, m]));
  const transfer = expense.type === 'transfer';
  const cat = getCategory(expense.category);
  const method = SPLIT_METHODS.find((m) => m.value === expense.splitMethod)?.label ?? 'Equally';
  const payerText = expense.payers.length === 1 ? nameOf(byId.get(expense.payers[0]!.memberId)) : `${expense.payers.length} people`;

  const people = Array.from(new Set([...expense.payers.map((p) => p.memberId), ...expense.splits.map((s) => s.memberId)])).map((mid) => {
    const paid = expense.payers.filter((p) => p.memberId === mid).reduce((s, p) => s + p.amountMinor, 0);
    const share = expense.splits.filter((s) => s.memberId === mid).reduce((s, x) => s + x.shareMinor, 0);
    const sign = expense.type === 'income' ? -1 : 1;
    return { member: byId.get(mid), id: mid, paid, share, net: sign * (paid - share) };
  });

  const duplicate = async () => {
    const { id: _id, createdAt: _c, updatedAt: _u, deletedAt: _d, lastEditedBy: _l, tier: _t, rev: _r, ...rest } = expense as typeof expense & { rev?: unknown };
    void [_id, _c, _u, _d, _l, _t, _r];
    const copy = await addExpense({ ...(rest as ExpenseInput), occurredOn: todayISO() });
    haptic.success();
    toast('Copied with today’s date', { label: 'Open', run: () => router.replace({ pathname: '/expense/[id]', params: { id: copy.id } }) });
  };

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${expense.title || cat.label}?`, message: 'You can undo this, or restore it later from Trash.', confirmLabel: 'Delete', destructive: true }))) return;
    await deleteExpense(expense.id);
    haptic.medium();
    toast('Expense deleted', { label: 'Undo', run: () => void restoreExpense(expense.id) });
    router.back();
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen title={expense.title || (transfer ? 'Settlement' : cat.label)} subtitle={group.name} back tabPadding={false}>
        <View style={{ alignItems: 'center', gap: space.sm, backgroundColor: c.surface, borderRadius: radius.xl, padding: space.xl }}>
          <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: transfer ? c.creditSoft : c.muted, alignItems: 'center', justifyContent: 'center' }}>
            {transfer ? <Handshake size={28} color={c.credit} /> : <CategoryIcon category={expense.category} color={c.fg} size={28} />}
          </View>
          <Text variant="display" accessibilityLabel={`Amount ${formatMinor(expense.amountMinor, expense.currency)}`}>
            {formatMinor(expense.amountMinor, expense.currency)}
          </Text>
          <Text tone="muted" center>
            {transfer ? 'Settlement' : cat.label} · {exactDate(expense.occurredOn)}
          </Text>
          {expense.type === 'income' ? (
            <View style={{ backgroundColor: c.creditSoft, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 }}>
              <Text variant="label" tone="credit">
                Income or refund
              </Text>
            </View>
          ) : null}
          {expense.rate ? (
            <Text variant="caption" tone="muted" center>
              1 {expense.rate.base} = {expense.rate.rate} {expense.rate.quote} ({expense.rate.source === 'manual' ? 'your rate' : 'rate when added'})
            </Text>
          ) : null}
          <Text variant="label" tone="muted" center>
            {transfer ? `${payerText} paid ${nameOf(byId.get(expense.splits[0]?.memberId ?? ''))}` : `${payerText} paid · split ${method.toLowerCase()}`}
          </Text>
        </View>

        <SectionLabel>Who owes what</SectionLabel>
        <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, paddingVertical: space.xs }}>
          {people.map((p, i) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <Avatar name={nameOf(p.member)} size={34} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {nameOf(p.member)}
                </Text>
                <Text variant="caption" tone="muted">
                  {p.paid ? `Paid ${formatMinor(p.paid, expense.currency)} · ` : ''}Share {formatMinor(p.share, expense.currency)}
                </Text>
              </View>
              <Text variant="bodyStrong" tone={p.net > 0 ? 'credit' : p.net < 0 ? 'debt' : 'muted'}>
                {p.net === 0 ? 'Even' : formatSigned(p.net, expense.currency, true)}
              </Text>
            </View>
          ))}
        </View>

        {expense.note ? (
          <>
            <SectionLabel>Note</SectionLabel>
            <Text selectable style={{ backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}>
              {expense.note}
            </Text>
          </>
        ) : null}

        <AttachmentGallery ownerType="expense" ownerId={expense.id} />
        {expense.tier === 'shared' ? <ExpenseComments expenseId={expense.id} /> : null}
        <EditHistory entityId={expense.id} />

        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
          {!transfer ? <Button label="Edit" icon={<Pencil size={16} color={c.primaryFg} />} onPress={() => setEditing(true)} style={{ flex: 1 }} /> : null}
          {!transfer ? <Button label="Copy" kind="tonal" icon={<Copy size={16} color={c.primary} />} onPress={() => void duplicate()} style={{ flex: 1 }} /> : null}
          <Button label="Delete" kind="danger" icon={<Trash2 size={16} color={c.debt} />} onPress={() => void remove()} style={{ flex: 1 }} />
        </View>
      </Screen>
      <ExpenseEditor visible={editing} onClose={() => setEditing(false)} group={group} editing={expense} />
    </View>
  );
}
