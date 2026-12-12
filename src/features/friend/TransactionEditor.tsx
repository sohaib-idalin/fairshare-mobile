import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { loadPendingForOwner, reconcileAttachments, type PendingAttachment } from '@/data/attachments';
import { findFriendTxnDuplicate } from '@/data/duplicates';
import { addTransaction, updateTransaction, type TransactionInput } from '@/data/repos';
import { useLiveQuery } from '@/data/useData';
import { formatMinor, toDecimalString } from '@/domain/money';
import type { Friend, FriendTransaction } from '@/domain/types';
import { EditHistory } from '@/features/expense/ExpenseExtras';
import { discardPending } from '@/platform/files';
import { humaneDate, todayISO } from '@/shared/lib/dates';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { AttachmentEditor } from '@/ui/Attachments';
import { Button } from '@/ui/Button';
import { AmountField, Field } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { sfx } from '@/ui/sound';
import { noteCurrencyUsed } from '@/ui/hooks';
import { AlertTriangle, Copy } from '@/ui/Icon';
import { CategoryPicker, CurrencyField, DateField } from '@/ui/Pickers';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { readAmount } from '../FriendSheets';

type Kind = FriendTransaction['type'];

/** Add or edit a direct transaction with a friend (the web app's transaction form). */
export function TransactionEditor({ visible, onClose, friend, editing, initialType = 'give' }: { visible: boolean; onClose: () => void; friend: Friend; editing?: FriendTransaction | undefined; initialType?: Kind }) {
  const { c } = useTheme();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const [type, setType] = useState<Kind>(initialType);
  const [payer, setPayer] = useState<'you' | 'friend'>('friend');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(friend.defaultCurrency ?? defaultCurrency);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [shown, setShown] = useState<string | null>(null);
  const key = visible ? (editing?.id ?? `new-${initialType}`) : null;
  if (key !== shown) {
    setShown(key);
    if (key) {
      setType(editing?.type ?? initialType);
      setPayer(editing?.settlementPayer ?? 'friend');
      setAmount(editing ? toDecimalString(editing.amountMinor, editing.currency) : '');
      setCurrency(editing?.currency ?? friend.defaultCurrency ?? defaultCurrency);
      setDate(editing?.occurredOn ?? todayISO());
      setNote(editing?.note ?? '');
      setCategory(editing?.category ?? '');
      setAttachments([]);
      setError(null);
    }
  }

  useEffect(() => {
    if (!visible || !editing) return;
    let alive = true;
    void loadPendingForOwner('friendTxn', editing.id).then((a) => alive && setAttachments(a));
    return () => {
      alive = false;
    };
  }, [visible, editing]);

  const parsed = amount.trim() ? readAmount(amount, currency) : null;
  const minor = parsed && !parsed.error ? parsed.minor : null;
  const duplicate = useLiveQuery(
    () => (visible && !editing && minor ? findFriendTxnDuplicate({ friendId: friend.id, amountMinor: minor, currency, occurredOn: date }) : Promise.resolve(undefined)),
    [visible, editing, minor, currency, date, friend.id],
  );

  const base = (): Omit<TransactionInput, 'friendId'> => ({
    type,
    amountMinor: minor ?? 0,
    currency,
    occurredOn: date,
    ...(note.trim() ? { note: note.trim() } : {}),
    ...(category ? { category } : {}),
    ...(type === 'settlement' ? { settlementPayer: payer } : {}),
  });

  const close = () => {
    if (!editing) discardPending(attachments);
    onClose();
  };

  const save = async () => {
    if (!parsed || parsed.error || !minor) {
      setError(parsed?.error ?? 'Enter an amount.');
      return;
    }
    setSaving(true);
    noteCurrencyUsed(currency);
    try {
      if (editing) {
        // Cleared fields are removed rather than left as they were.
        await updateTransaction(editing.id, { ...base(), note: note.trim() || undefined, category: category || undefined } as Partial<TransactionInput>);
        await reconcileAttachments('friendTxn', editing.id, attachments);
        toast('Transaction updated');
      } else {
        const created = await addTransaction({ friendId: friend.id, ...base() });
        await reconcileAttachments('friendTxn', created.id, attachments);
        toast('Transaction added');
      }
      haptic.success();
      sfx.tap();
      onClose();
    } catch {
      haptic.warn();
      toast('Couldn’t save the transaction. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    if (!minor) return;
    setSaving(true);
    try {
      await addTransaction({ friendId: friend.id, ...base(), occurredOn: todayISO() });
      toast('Copied to today');
      haptic.success();
      sfx.tap();
      onClose();
    } catch {
      haptic.warn();
      toast('Couldn’t copy the transaction. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const explain =
    type === 'give' ? `You paid or lent. ${friend.name} owes you more.` : type === 'receive' ? `${friend.name} gave you money. That lowers what they owe.` : 'Record a payment that settles what’s owed.';

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={editing ? 'Edit transaction' : `With ${friend.name}`}
      footer={
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {editing ? (
            <Button label="Copy" kind="ghost" size="lg" disabled={!minor || saving} icon={<Copy size={18} color={c.primary} />} onPress={() => void copy()} />
          ) : null}
          <View style={{ flex: 1 }}>
            <Button label={editing ? 'Save changes' : duplicate ? 'Add anyway' : 'Add'} size="lg" busy={saving} onPress={() => void save()} />
          </View>
        </View>
      }
    >
      {duplicate ? (
        <View style={{ flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: c.warnSoft }}>
          <AlertTriangle size={18} color={c.warn} />
          <Text variant="label" style={{ flex: 1, color: c.warn }}>
            You already have {formatMinor(duplicate.amountMinor, duplicate.currency)} with {friend.name} on {humaneDate(duplicate.occurredOn)}. Is this a different one?
          </Text>
        </View>
      ) : null}
      <Segmented
        label="Kind"
        value={type}
        onChange={setType}
        options={[
          { value: 'give', label: 'You paid' },
          { value: 'receive', label: 'You got' },
          { value: 'settlement', label: 'Settle' },
        ]}
      />
      <Text variant="caption" tone="muted">
        {explain}
      </Text>
      {type === 'settlement' ? (
        <Segmented
          label="Who paid"
          value={payer}
          onChange={setPayer}
          options={[
            { value: 'friend', label: `${friend.name} paid you` },
            { value: 'you', label: `You paid ${friend.name}` },
          ]}
        />
      ) : null}
      <AmountField label="Amount" currency={currency} value={amount} onChangeText={(t) => (setAmount(t), setError(null))} error={error} autoFocus={!editing} />
      <CurrencyField value={currency} onChange={setCurrency} />
      <DateField value={date} onChange={setDate} />
      <Field label="Note" value={note} onChangeText={(t) => setNote(t.slice(0, 500))} placeholder="What was it for? (optional)" multiline style={{ minHeight: 72, textAlignVertical: 'top', paddingTop: 12 }} />
      <CategoryPicker value={category} onChange={(k) => setCategory(k ?? '')} allowClear />
      <AttachmentEditor value={attachments} onChange={setAttachments} />
      {editing ? <EditHistory entityId={editing.id} /> : null}
    </Sheet>
  );
}
