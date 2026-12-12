import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { loadPendingForOwner, reconcileAttachments, type PendingAttachment } from '@/data/attachments';
import { db } from '@/data/db';
import { findExpenseDuplicate } from '@/data/duplicates';
import { saveTemplate } from '@/data/extras';
import { addExpense, updateExpense, type ExpenseInput } from '@/data/repos';
import { groupMembers } from '@/data/select';
import { useAppData, useLiveQuery } from '@/data/useData';
import { convert, formatMinor, money, toDecimalString } from '@/domain/money';
import { rateString } from '@/domain/rates';
import type { SplitMethod } from '@/domain/split';
import type { Expense, ExpenseTemplate, Group } from '@/domain/types';
import { discardPending } from '@/platform/files';
import { getCategory } from '@/shared/lib/categories';
import { humaneDate, todayISO } from '@/shared/lib/dates';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { AttachmentEditor } from '@/ui/Attachments';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Chip';
import { AmountField, Field } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { sfx } from '@/ui/sound';
import { noteCurrencyUsed } from '@/ui/hooks';
import { AlertTriangle, ChevronDown, ChevronUp, Star, Users } from '@/ui/Icon';
import { InlineNumber } from '@/ui/Inputs';
import { CategoryPicker, CurrencyField, DateField } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { readAmount } from '../FriendSheets';
import { nameOfMember, safeParse, SplitEditor } from './SplitEditor';

type Draft = {
  type: Expense['type'];
  amount: string;
  currency: string;
  title: string;
  category: string | undefined;
  date: string;
  note: string;
  participants: string[];
  payerMode: 'single' | 'multiple';
  singlePayer: string;
  payerAmounts: Record<string, string>;
  method: SplitMethod;
  rate: string;
};

/**
 * Add or edit a group expense: amount (with the calculator), who paid (one
 * person or several), who it's for, how to split it five ways, a foreign
 * currency with its rate, category, date, note, receipts and templates.
 */
export function ExpenseEditor({ visible, onClose, group, editing }: { visible: boolean; onClose: () => void; group: Group; editing?: Expense | undefined }) {
  const data = useAppData();
  const { c } = useTheme();
  const members = useMemo(() => (data ? groupMembers(data, group.id) : []), [data, group.id]);
  const youId = members.find((m) => m.kind === 'you')?.id ?? members[0]?.id ?? '';
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const rates = useSettings((s) => s.rates);
  const lastCategory = useSettings((s) => s.lastCategory[group.id]);

  const fresh = (): Draft => ({
    type: editing?.type ?? 'expense',
    amount: editing ? toDecimalString(editing.amountMinor, editing.currency) : '',
    currency: editing?.currency ?? group.currency,
    title: editing?.title ?? '',
    category: editing ? editing.category : lastCategory,
    date: editing?.occurredOn ?? todayISO(),
    note: editing?.note ?? '',
    participants: editing ? editing.splits.map((s) => s.memberId) : members.map((m) => m.id),
    payerMode: editing && editing.payers.length > 1 ? 'multiple' : 'single',
    singlePayer: editing && editing.payers.length === 1 ? editing.payers[0]!.memberId : youId,
    payerAmounts: editing ? Object.fromEntries(editing.payers.map((p) => [p.memberId, toDecimalString(p.amountMinor, editing.currency)])) : {},
    method: editing?.splitMethod ?? 'equal',
    rate: editing?.rate?.rate ?? '',
  });

  const [d, setD] = useState<Draft>(fresh);
  const [splitKey, setSplitKey] = useState(0);
  const [shares, setShares] = useState<Record<string, number> | null>(null);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) {
      setD(fresh());
      setSplitKey((k) => k + 1);
      setShares(null);
      setAttachments([]);
      setTouched(false);
      setMore(!!editing && (editing.currency !== group.currency || !!editing.note || editing.occurredOn !== todayISO()));
    }
  }
  const set = (patch: Partial<Draft>) => setD((p) => ({ ...p, ...patch }));

  useEffect(() => {
    if (!visible || !editing) return;
    let alive = true;
    void loadPendingForOwner('expense', editing.id).then((a) => alive && setAttachments(a));
    return () => {
      alive = false;
    };
  }, [visible, editing]);

  const templates = useLiveQuery(() => db.expenseTemplates.where('groupId').equals(group.id).toArray(), [group.id]);

  const parsed = d.amount.trim() ? readAmount(d.amount, d.currency) : null;
  const total = parsed && !parsed.error ? parsed.minor : null;
  const foreign = d.currency !== group.currency;
  const suggestedRate = useMemo(() => rateString(d.currency, group.currency, defaultCurrency, rates) ?? '', [d.currency, group.currency, defaultCurrency, rates]);
  const effectiveRate = d.rate.trim() || suggestedRate;
  const rateOk = !foreign || (Number.isFinite(Number(effectiveRate)) && Number(effectiveRate) > 0);
  const converted = foreign && rateOk && total ? convert(money(total, d.currency), group.currency, effectiveRate) : null;

  const participantMembers = members.filter((m) => d.participants.includes(m.id));
  const payers =
    total == null
      ? []
      : d.payerMode === 'single'
        ? [{ memberId: d.singlePayer, amountMinor: total }]
        : members.map((m) => ({ memberId: m.id, amountMinor: safeParse(d.payerAmounts[m.id], d.currency) })).filter((p) => p.amountMinor > 0);
  const payerSum = payers.reduce((s, p) => s + p.amountMinor, 0);
  const payersOk = total != null && payerSum === total;

  const duplicate = useLiveQuery(
    () => (!editing && total ? findExpenseDuplicate({ groupId: group.id, amountMinor: total, currency: d.currency, occurredOn: d.date, type: d.type }) : Promise.resolve(undefined)),
    [editing?.id, total, d.currency, d.date, d.type, group.id],
  );

  const problem =
    !d.amount.trim() ? 'Enter an amount'
    : parsed?.error ? parsed.error
    : d.participants.length === 0 ? 'Tick at least one person it was for'
    : !payersOk ? `Payers add up to ${formatMinor(payerSum, d.currency)}, not ${formatMinor(total ?? 0, d.currency)}`
    : !shares ? 'The split doesn’t add up yet'
    : !rateOk ? 'Enter an exchange rate above zero'
    : null;

  const close = () => {
    if (!editing) discardPending(attachments);
    onClose();
  };

  const save = async () => {
    setTouched(true);
    if (problem || total == null || !shares) {
      haptic.warn();
      return;
    }
    setBusy(true);
    noteCurrencyUsed(d.currency);
    if (d.category) useSettings.getState().set({ lastCategory: { ...useSettings.getState().lastCategory, [group.id]: d.category } });
    const payload: ExpenseInput = {
      groupId: group.id,
      type: d.type,
      occurredOn: d.date,
      currency: d.currency,
      amountMinor: total,
      splitMethod: d.method,
      payers,
      splits: participantMembers.map((m) => ({ memberId: m.id, shareMinor: shares[m.id] ?? 0 })),
    };
    if (d.title.trim()) payload.title = d.title.trim();
    if (d.category) payload.category = d.category;
    if (d.note.trim()) payload.note = d.note.trim();
    if (foreign && rateOk) payload.rate = { base: d.currency, quote: group.currency, rate: effectiveRate, source: d.rate.trim() ? 'manual' : 'snapshot', fetchedAt: new Date().toISOString() };
    try {
      if (editing) {
        // Clear fields that were emptied, so the edit really removes them.
        const patch: Partial<ExpenseInput> = { ...payload };
        if (!payload.title) (patch as Record<string, unknown>).title = undefined;
        if (!payload.note) (patch as Record<string, unknown>).note = undefined;
        if (!payload.category) (patch as Record<string, unknown>).category = undefined;
        if (!payload.rate) (patch as Record<string, unknown>).rate = undefined;
        await updateExpense(editing.id, patch);
        await reconcileAttachments('expense', editing.id, attachments);
        toast('Expense updated');
      } else {
        const created = await addExpense(payload);
        await reconcileAttachments('expense', created.id, attachments);
        toast(`Added ${d.title.trim() || getCategory(d.category).label}`);
      }
      haptic.success();
      sfx.tap();
      onClose();
    } catch {
      haptic.warn();
      toast('Couldn’t save the expense. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const applyTemplate = (t: ExpenseTemplate) => {
    const ids = new Set(members.map((m) => m.id));
    const parts = t.splits.map((s) => s.memberId).filter((id) => ids.has(id));
    const validPayers = t.payers.filter((p) => ids.has(p.memberId));
    set({
      title: t.title ?? '',
      category: t.category ?? d.category,
      method: t.splitMethod,
      participants: parts.length ? parts : members.map((m) => m.id),
      ...(t.amountMinor != null ? { amount: toDecimalString(t.amountMinor, d.currency) } : {}),
      ...(validPayers.length > 1
        ? { payerMode: 'multiple' as const, payerAmounts: Object.fromEntries(validPayers.map((p) => [p.memberId, toDecimalString(p.amountMinor, d.currency)])) }
        : { payerMode: 'single' as const, singlePayer: validPayers[0]?.memberId ?? d.singlePayer }),
    });
    setSplitKey((k) => k + 1);
    toast(`Filled in from “${t.name}”`);
  };

  const saveAsTemplate = async () => {
    if (total == null || !shares) return;
    try {
    await saveTemplate({
      groupId: group.id,
      name: d.title.trim() || getCategory(d.category).label,
      splitMethod: d.method,
      payers,
      splits: participantMembers.map((m) => ({ memberId: m.id, shareMinor: shares[m.id] ?? 0 })),
      ...(d.title.trim() ? { title: d.title.trim() } : {}),
      ...(d.category ? { category: d.category } : {}),
      amountMinor: total,
    });
    } catch {
      haptic.warn();
      toast('Couldn’t save the template. Please try again.');
      return;
    }
    haptic.success();
    sfx.tap();
    toast('Saved as a template. Tap it next time to fill this in.');
  };

  const toggle = (id: string) => set({ participants: d.participants.includes(id) ? d.participants.filter((x) => x !== id) : [...d.participants, id] });

  const label = editing ? 'Save changes' : duplicate ? 'Add anyway' : d.type === 'income' ? 'Add refund' : 'Add expense';

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={editing ? 'Edit expense' : `Add to ${group.name}`}
      footer={
        <View style={{ gap: space.xs }}>
          {touched && problem ? (
            <Text variant="caption" tone="debt" center accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
          <Button label={label} onPress={() => void save()} busy={busy} size="lg" />
        </View>
      }
    >
      {duplicate ? (
        <View style={{ flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: c.warnSoft }}>
          <AlertTriangle size={18} color={c.warn} />
          <Text variant="label" style={{ flex: 1, color: c.warn }}>
            {group.name} already has {formatMinor(duplicate.amountMinor, duplicate.currency)} on {humaneDate(duplicate.occurredOn)}
            {duplicate.title ? ` (“${duplicate.title}”)` : ''}. Is this a different one?
          </Text>
        </View>
      ) : null}

      {d.type !== 'transfer' ? (
        <Segmented
          label="Kind"
          value={d.type}
          onChange={(type) => set({ type })}
          options={[
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income or refund' },
          ]}
        />
      ) : null}

      {!editing && templates && templates.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text variant="label" tone="muted">
            Templates
          </Text>
          <ChipRow>
            {templates.map((t) => (
              <Chip key={t.id} label={t.name} onPress={() => applyTemplate(t)} icon={(fg) => <Star size={14} color={fg} />} />
            ))}
          </ChipRow>
        </View>
      ) : null}

      <AmountField label="Amount" currency={d.currency} value={d.amount} onChangeText={(amount) => set({ amount })} error={touched ? parsed?.error : null} autoFocus={!editing} />
      <Field label="What was it" value={d.title} onChangeText={(title) => set({ title })} placeholder="Dinner at Jemaa" maxLength={80} />
      <View style={{ gap: 6 }}>
        <Text variant="label" tone="muted">
          Category
        </Text>
        <CategoryPicker value={d.category} onChange={(category) => set({ category })} allowClear />
      </View>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text variant="label" tone="muted" style={{ flex: 1 }}>
            Paid by
          </Text>
          <PressableScale onPress={() => set({ payerMode: d.payerMode === 'single' ? 'multiple' : 'single' })} style={{ paddingVertical: 6, paddingHorizontal: 4 }}>
            <Text variant="label" tone="primary">
              {d.payerMode === 'single' ? 'Several people paid' : 'One person paid'}
            </Text>
          </PressableScale>
        </View>
        {d.payerMode === 'single' ? (
          <ChipRow label="Paid by">
            {members.map((m) => (
              <Chip key={m.id} label={nameOfMember(m)} role="radio" active={d.singlePayer === m.id} onPress={() => set({ singlePayer: m.id })} icon={<Avatar name={m.displayName} size={22} />} tone="soft" />
            ))}
          </ChipRow>
        ) : (
          <View style={{ gap: space.xs }}>
            {members.map((m) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.muted, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 10 }}>
                <Avatar name={m.displayName} size={28} />
                <Text style={{ flex: 1 }} numberOfLines={1}>
                  {nameOfMember(m)}
                </Text>
                <InlineNumber label={`${nameOfMember(m)} paid`} value={d.payerAmounts[m.id] ?? ''} onChangeText={(v) => set({ payerAmounts: { ...d.payerAmounts, [m.id]: v } })} />
              </View>
            ))}
            <Text variant="caption" tone={payersOk ? 'credit' : 'debt'}>
              Paid so far {formatMinor(payerSum, d.currency)}
              {total != null ? ` of ${formatMinor(total, d.currency)}` : ''}
            </Text>
          </View>
        )}
      </View>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Text variant="label" tone="muted" style={{ flex: 1 }}>
            For whom
          </Text>
          <PressableScale onPress={() => set({ participants: members.map((m) => m.id) })} accessibilityLabel="Everyone" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 }}>
            <Users size={14} color={c.primary} />
            <Text variant="label" tone="primary">
              Everyone
            </Text>
          </PressableScale>
          <PressableScale onPress={() => set({ participants: [] })} style={{ paddingVertical: 6 }}>
            <Text variant="label" tone="muted">
              No one
            </Text>
          </PressableScale>
        </View>
        <ChipRow label="For whom">
          {members.map((m) => (
            <Chip key={m.id} label={nameOfMember(m)} role="checkbox" active={d.participants.includes(m.id)} onPress={() => toggle(m.id)} icon={<Avatar name={m.displayName} size={22} />} tone="soft" />
          ))}
        </ChipRow>
      </View>

      {total != null && total > 0 && participantMembers.length > 0 ? (
        <SplitEditor
          key={splitKey}
          total={total}
          currency={d.currency}
          participants={participantMembers}
          method={d.method}
          onMethodChange={(method) => set({ method })}
          onResult={setShares}
          initialShares={editing && editing.amountMinor === total ? Object.fromEntries(editing.splits.map((s) => [s.memberId, s.shareMinor])) : undefined}
        />
      ) : null}

      <PressableScale onPress={() => setMore((v) => !v)} accessibilityState={{ expanded: more }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}>
        <Text variant="bodyStrong" tone="primary">
          {more ? 'Fewer options' : 'Date, currency, note and receipts'}
        </Text>
        {more ? <ChevronUp size={18} color={c.primary} /> : <ChevronDown size={18} color={c.primary} />}
      </PressableScale>
      {more ? (
        <View style={{ gap: space.lg }}>
          <DateField value={d.date} onChange={(date) => set({ date })} />
          <CurrencyField value={d.currency} onChange={(currency) => set({ currency, rate: '' })} hint={foreign ? `The group uses ${group.currency}` : 'Same as the group'} />
          {foreign ? (
            <View style={{ gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: c.muted }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Text style={{ flex: 1 }}>1 {d.currency} =</Text>
                <InlineNumber label={`Rate from ${d.currency} to ${group.currency}`} value={d.rate} onChangeText={(rate) => set({ rate })} suffix={group.currency} width={150} />
              </View>
              <Text variant="caption" tone={rateOk ? 'muted' : 'debt'}>
                {!rateOk
                  ? 'Enter a rate above zero.'
                  : `${d.rate.trim() ? 'Your rate.' : `Usual rate ${effectiveRate.slice(0, 8)}.`}${converted ? ` About ${formatMinor(converted.minor, group.currency)} in ${group.currency}.` : ''} Balances stay in ${d.currency}.`}
              </Text>
            </View>
          ) : null}
          <Field label="Note" value={d.note} onChangeText={(note) => set({ note: note.slice(0, 500) })} placeholder="Optional" multiline style={{ minHeight: 84, textAlignVertical: 'top', paddingTop: 12 }} />
          <AttachmentEditor value={attachments} onChange={setAttachments} />
          <Button label="Save as a template" kind="ghost" icon={<Star size={16} color={c.primary} />} onPress={() => void saveAsTemplate()} disabled={!!problem} />
        </View>
      ) : null}
    </Sheet>
  );
}
