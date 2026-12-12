import { useState } from 'react';
import { View } from 'react-native';
import { findExpenseDuplicate } from '@/data/duplicates';
import { addExpense } from '@/data/repos';
import { useLiveQuery } from '@/data/useData';
import { formatMinor, toDecimalString } from '@/domain/money';
import type { Group, GroupMember } from '@/domain/types';
import { humaneDate, todayISO } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Chip';
import { AmountField } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { sfx } from '@/ui/sound';
import { AlertTriangle } from '@/ui/Icon';
import { DateField } from '@/ui/Pickers';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { readAmount } from '../FriendSheets';

export interface SettleInit {
  from: string;
  to: string;
  amountMinor: number;
  currency: string;
}

const nameOf = (m: GroupMember | undefined) => (!m ? 'Someone' : m.kind === 'you' ? 'You' : m.displayName);

/** Record that one member paid another back. It's a payment, not a shared cost. */
export function SettleSheet({ visible, onClose, group, members, initial, onDone }: { visible: boolean; onClose: () => void; group: Group; members: GroupMember[]; initial: SettleInit | null; onDone?: () => void }) {
  const { c } = useTheme();
  const you = members.find((m) => m.kind === 'you') ?? members[0];
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(group.currency);
  const [date, setDate] = useState(todayISO());
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) {
      const f = initial?.from ?? you?.id ?? '';
      setFrom(f);
      setTo(initial?.to ?? members.find((m) => m.id !== f)?.id ?? '');
      setCurrency(initial?.currency ?? group.currency);
      setAmount(initial ? toDecimalString(initial.amountMinor, initial.currency) : '');
      setDate(todayISO());
      setTouched(false);
    }
  }
  const parsed = amount.trim() ? readAmount(amount, currency) : null;
  const minor = parsed && !parsed.error ? parsed.minor : null;
  const duplicate = useLiveQuery(
    () => (visible && minor ? findExpenseDuplicate({ groupId: group.id, amountMinor: minor, currency, occurredOn: date, type: 'transfer' }) : Promise.resolve(undefined)),
    [visible, minor, currency, date, group.id],
  );
  const problem = from === to ? 'Pick two different people' : !amount.trim() ? 'Enter an amount' : parsed?.error ?? null;
  const byId = new Map(members.map((m) => [m.id, m]));

  const save = async () => {
    setTouched(true);
    if (problem || minor == null) return haptic.warn();
    setBusy(true);
    try {
      await addExpense({
        groupId: group.id,
        type: 'transfer',
        title: 'Settlement',
        occurredOn: date,
        currency,
        amountMinor: minor,
        splitMethod: 'exact',
        payers: [{ memberId: from, amountMinor: minor }],
        splits: [{ memberId: to, shareMinor: minor }],
      });
      haptic.success();
      sfx.success();
      toast(`${nameOf(byId.get(from))} paid ${nameOf(byId.get(to))} ${formatMinor(minor, currency)}`);
      onClose();
      onDone?.();
    } catch {
      haptic.warn();
      toast('Couldn’t record the payment. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Record a payment"
      footer={
        <View style={{ gap: space.xs }}>
          {touched && problem ? (
            <Text variant="caption" tone="debt" center>
              {problem}
            </Text>
          ) : null}
          <Button label={duplicate ? 'Record anyway' : 'Record payment'} onPress={() => void save()} busy={busy} size="lg" />
        </View>
      }
    >
      <Text tone="muted">One person pays another back directly. It isn’t a shared cost.</Text>
      {duplicate ? (
        <View style={{ flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: c.warnSoft }}>
          <AlertTriangle size={18} color={c.warn} />
          <Text variant="label" style={{ flex: 1, color: c.warn }}>
            A payment of {formatMinor(duplicate.amountMinor, duplicate.currency)} on {humaneDate(duplicate.occurredOn)} is already recorded here.
          </Text>
        </View>
      ) : null}
      <View style={{ gap: 6 }}>
        <Text variant="label" tone="muted">
          Who paid
        </Text>
        <ChipRow label="Who paid">
          {members.map((m) => (
            <Chip key={m.id} label={nameOf(m)} role="radio" active={from === m.id} onPress={() => setFrom(m.id)} icon={<Avatar name={m.displayName} size={22} />} tone="soft" />
          ))}
        </ChipRow>
      </View>
      <View style={{ gap: 6 }}>
        <Text variant="label" tone="muted">
          Who got the money
        </Text>
        <ChipRow label="Who got the money">
          {members.map((m) => (
            <Chip key={m.id} label={nameOf(m)} role="radio" active={to === m.id} onPress={() => setTo(m.id)} icon={<Avatar name={m.displayName} size={22} />} tone="soft" />
          ))}
        </ChipRow>
      </View>
      <AmountField label="Amount" currency={currency} value={amount} onChangeText={setAmount} error={touched ? parsed?.error : null} />
      <DateField value={date} onChange={setDate} />
    </Sheet>
  );
}
