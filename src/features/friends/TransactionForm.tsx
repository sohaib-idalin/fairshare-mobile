import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Copy } from 'lucide-react-native';
import { Sheet } from '@/ui/Sheet';
import { Segmented } from '@/ui/Controls';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import { AmountPad } from '@/ui/AmountPad';
import { CurrencySelect } from '@/ui/CurrencySelect';
import { DateField } from '@/ui/DateField';
import { CategorySelect } from '@/ui/CategorySelect';
import { ReceiptsField } from '@/ui/ReceiptsField';
import { EditHistory } from '@/ui/EditHistory';
import { Banner } from '@/ui/Banner';
import { useToast } from '@/ui/Toast';
import { addTransaction, updateTransaction } from '@/data/repos';
import { loadPendingForOwner, reconcileAttachments, type PendingAttachment } from '@/data/attachments';
import { useAppData } from '@/data/useData';
import { usedCurrencies } from '@/data/select';
import { formatMinor } from '@/domain/money';
import { humaneDate, todayISO } from '@/lib/dates';
import { useSettings } from '@/features/settings/store';
import type { Friend, FriendTransaction } from '@/domain/types';
import { sfx } from '@/lib/sound';

type TxnType = FriendTransaction['type'];

/** Add or edit a payment with one friend. Opens on mount; onClose runs once it has slid away. */
export function TransactionForm({ friend, editing, initialType, onClose }: { friend: Friend; editing?: FriendTransaction | undefined; initialType?: TxnType; onClose: () => void }) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const data = useAppData();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const haptics = useSettings((s) => s.haptics);
  const [type, setType] = useState<TxnType>(editing?.type ?? initialType ?? 'give');
  const [payer, setPayer] = useState<'you' | 'friend'>(editing?.settlementPayer ?? 'friend');
  const [minor, setMinor] = useState<number | null>(editing?.amountMinor ?? null);
  const [currency, setCurrency] = useState(editing?.currency ?? friend.defaultCurrency ?? defaultCurrency);
  const [date, setDate] = useState(editing?.occurredOn ?? todayISO());
  const [note, setNote] = useState(editing?.note ?? '');
  const [category, setCategory] = useState(editing?.category ?? '');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sheet.current?.present();
  }, []);
  useEffect(() => {
    let alive = true;
    if (editing) void loadPendingForOwner('friendTxn', editing.id).then((a) => alive && setAttachments(a));
    return () => {
      alive = false;
    };
  }, [editing]);

  const valid = minor != null && minor > 0;
  const duplicateOf = useMemo(
    () =>
      !editing && valid
        ? data.transactions.find((t) => !t.deletedAt && t.friendId === friend.id && t.amountMinor === minor && t.currency === currency && t.occurredOn === date)
        : undefined,
    [editing, valid, data.transactions, friend.id, minor, currency, date],
  );
  const recent = useMemo(() => usedCurrencies(data), [data]);

  const fields = () => ({
    type,
    amountMinor: minor!,
    currency,
    ...(note.trim() ? { note: note.trim() } : {}),
    ...(category ? { category } : {}),
    ...(type === 'settlement' ? { settlementPayer: payer } : {}),
  });

  const done = (message: string) => {
    toast(message);
    sfx.tap();
    if (haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    sheet.current?.dismiss();
  };

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      if (editing) {
        await updateTransaction(editing.id, { ...fields(), occurredOn: date });
        await reconcileAttachments('friendTxn', editing.id, attachments);
        done('Transaction updated');
      } else {
        const created = await addTransaction({ friendId: friend.id, ...fields(), occurredOn: date });
        await reconcileAttachments('friendTxn', created.id, attachments);
        done('Transaction added');
      }
    } finally {
      setSaving(false);
    }
  };

  const duplicate = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await addTransaction({ friendId: friend.id, ...fields(), occurredOn: todayISO() });
      done('Transaction duplicated');
    } finally {
      setSaving(false);
    }
  };

  const explain =
    type === 'give'
      ? `You paid or lent, so ${friend.name} owes you more.`
      : type === 'receive'
        ? `${friend.name} gave you money, so they owe you less.`
        : 'Record a payment that settles what is owed.';

  return (
    <Sheet ref={sheet} title={editing ? 'Edit transaction' : `Add transaction with ${friend.name}`} onDismiss={onClose}>
      <View className="gap-4">
        {duplicateOf ? (
          <Banner message={`You already have ${formatMinor(duplicateOf.amountMinor, duplicateOf.currency)} with ${friend.name} on ${humaneDate(duplicateOf.occurredOn)}. You can still add this one.`} />
        ) : null}
        <View className="gap-2">
          <Segmented
            value={type}
            onChange={setType}
            options={[
              { value: 'give', label: 'You paid' },
              { value: 'receive', label: 'You received' },
              { value: 'settlement', label: 'Settle' },
            ]}
          />
          <Text variant="caption" tone="muted">
            {explain}
          </Text>
          {type === 'settlement' ? (
            <Segmented
              value={payer}
              onChange={setPayer}
              options={[
                { value: 'friend', label: `${friend.name} paid you` },
                { value: 'you', label: `You paid ${friend.name}` },
              ]}
            />
          ) : null}
        </View>
        <AmountPad currency={currency} initialMinor={editing?.amountMinor} onChange={setMinor} />
        <CurrencySelect label="Currency" value={currency} onChange={setCurrency} recent={recent} />
        <DateField value={date} onChange={setDate} />
        <TextField inSheet label="Note" hint="Optional" value={note} onChangeText={(t) => setNote(t.slice(0, 500))} placeholder="What was it for?" multiline testID="txn-note" />
        <CategorySelect value={category} onChange={setCategory} allowClear />
        <ReceiptsField value={attachments} onChange={setAttachments} />
        {editing ? <EditHistory entityType="friendTxn" entityId={editing.id} /> : null}
        <View className="flex-row gap-2 pt-1">
          {editing ? (
            <Button label="Duplicate" icon={Copy} variant="ghost" disabled={!valid} onPress={() => void duplicate()} />
          ) : (
            <Button label="Cancel" variant="ghost" className="flex-1" onPress={() => sheet.current?.dismiss()} />
          )}
          <Button
            label={duplicateOf ? 'Add anyway' : editing ? 'Save' : 'Add'}
            className="flex-1"
            loading={saving}
            disabled={!valid}
            onPress={() => void save()}
            testID="txn-save"
          />
        </View>
      </View>
    </Sheet>
  );
}
