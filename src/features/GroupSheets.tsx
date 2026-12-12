import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { addExpense, createGroup, type ExpenseInput } from '@/data/repos';
import { activeFriends, groupMembers } from '@/data/select';
import { useAppData } from '@/data/useData';
import { computeSplit } from '@/domain/split';
import type { Group } from '@/domain/types';
import { todayISO } from '@/shared/lib/dates';
import { BUILTIN_CATEGORIES as CATEGORIES } from '@/shared/lib/categories';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { AmountField, Field } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { Check, CategoryIcon } from '@/ui/Icon';
import { formatSigned } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { readAmount } from './FriendSheets';
import { CurrencyChips } from './rows';

/** A person you can tick on or off. */
function PickChip({ name, color, on, onPress }: { name: string; color?: string | undefined; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={name}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: on ? c.primarySoft : c.muted, borderWidth: 1.5, borderColor: on ? c.primary : 'transparent' }}
    >
      <Avatar name={name} color={color} size={28} />
      <Text variant="label">{name}</Text>
      {on ? <Check size={16} color={c.primary} /> : null}
    </PressableScale>
  );
}

export function NewGroupSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated?: (g: Group) => void }) {
  const data = useAppData();
  const { defaultCurrency, displayName } = useSettings();
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) {
      setName('');
      setPicked([]);
      setError(null);
      setCurrency(defaultCurrency);
    }
  }
  const friends = data ? activeFriends(data) : [];

  const save = async () => {
    if (!name.trim()) return setError('Give the group a name');
    setBusy(true);
    const members = friends.filter((f) => picked.includes(f.id)).map((f) => ({ displayName: f.name, kind: 'friend' as const, linkedFriendId: f.id }));
    const res = await createGroup({ name, currency, members }, displayName || 'You');
    setBusy(false);
    if (!res.ok) return setError(res.reason);
    haptic.success();
    toast(`Created ${res.value.name}`);
    onClose();
    onCreated?.(res.value);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="New group" footer={<Button label="Create group" onPress={save} busy={busy} size="lg" />}>
      <Field label="Group name" value={name} onChangeText={(t) => (setName(t), setError(null))} placeholder="Marrakech trip" error={error} autoFocus />
      <Text variant="label" tone="muted">
        Currency
      </Text>
      <CurrencyChips value={currency} options={['MAD', 'EUR', 'USD']} onChange={setCurrency} />
      <Text variant="label" tone="muted">
        Who’s in it besides you
      </Text>
      {friends.length === 0 ? (
        <Text tone="muted">Add friends first, then you can put them in groups.</Text>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {friends.map((f) => (
            <PickChip key={f.id} name={f.name} color={f.avatarColor} on={picked.includes(f.id)} onPress={() => setPicked((p) => (p.includes(f.id) ? p.filter((x) => x !== f.id) : [...p, f.id]))} />
          ))}
        </View>
      )}
    </Sheet>
  );
}

/** Add an expense, split equally between the people ticked. */
export function ExpenseSheet({ visible, onClose, group }: { visible: boolean; onClose: () => void; group: Group }) {
  const data = useAppData();
  const { c } = useTheme();
  const members = useMemo(() => (data ? groupMembers(data, group.id) : []), [data, group.id]);
  const you = members.find((m) => m.kind === 'you') ?? members[0];
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState<string | undefined>(you?.id);
  const [among, setAmong] = useState<string[]>(members.map((m) => m.id));
  const [category, setCategory] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) {
      setTitle('');
      setAmount('');
      setPayer(you?.id);
      setAmong(members.map((m) => m.id));
      setCategory(undefined);
      setError(null);
    }
  }

  const parsed = amount.trim() ? readAmount(amount, group.currency) : null;
  const ordered = members.filter((m) => among.includes(m.id)).map((m) => m.id);
  const preview = parsed && !parsed.error && ordered.length ? computeSplit({ method: 'equal', total: parsed.minor, participantIds: ordered }).shares : null;

  const save = async () => {
    const r = readAmount(amount, group.currency);
    if (r.error) return setError(r.error);
    if (!payer) return setError('Pick who paid');
    if (ordered.length === 0) return setError('Tick at least one person to split with');
    setBusy(true);
    const { shares } = computeSplit({ method: 'equal', total: r.minor, participantIds: ordered });
    const input: ExpenseInput = {
      groupId: group.id,
      type: 'expense',
      occurredOn: todayISO(),
      currency: group.currency,
      amountMinor: r.minor,
      splitMethod: 'equal',
      payers: [{ memberId: payer, amountMinor: r.minor }],
      splits: ordered.map((id) => ({ memberId: id, shareMinor: shares[id] ?? 0 })),
    };
    if (title.trim()) input.title = title.trim();
    if (category) input.category = category;
    await addExpense(input);
    setBusy(false);
    haptic.success();
    toast(`Added ${title.trim() || 'expense'}`);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`Add to ${group.name}`} footer={<Button label="Add expense" onPress={save} busy={busy} size="lg" />}>
      <Field label="What was it" value={title} onChangeText={setTitle} placeholder="Groceries" />
      <AmountField label="Amount" currency={group.currency} value={amount} onChangeText={(t) => (setAmount(t), setError(null))} error={error} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {CATEGORIES.slice(0, 10).map((cat) => {
          const on = category === cat.key;
          return (
            <PressableScale
              key={cat.key}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={cat.label}
              onPress={() => setCategory(on ? undefined : cat.key)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? c.primary : c.muted }}
            >
              <CategoryIcon category={cat.key} size={16} color={on ? c.primaryFg : c.fg} />
              <Text variant="caption" style={{ color: on ? c.primaryFg : c.fg }}>
                {cat.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      <Text variant="label" tone="muted">
        Paid by
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {members.map((m) => (
          <PickChip key={m.id} name={m.kind === 'you' ? 'You' : m.displayName} on={payer === m.id} onPress={() => setPayer(m.id)} />
        ))}
      </View>
      <Text variant="label" tone="muted">
        Split equally between
      </Text>
      <View style={{ gap: space.xs }}>
        {members.map((m) => {
          const on = among.includes(m.id);
          const share = preview?.[m.id];
          return (
            <PressableScale
              key={m.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => setAmong((a) => (a.includes(m.id) ? a.filter((x) => x !== m.id) : [...a, m.id]))}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 8 }}
            >
              <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? <Check size={14} color={c.primaryFg} strokeWidth={3} /> : null}
              </View>
              <Text style={{ flex: 1 }}>{m.kind === 'you' ? 'You' : m.displayName}</Text>
              {on && share !== undefined ? <Text tone="muted">{formatSigned(share, group.currency)}</Text> : null}
            </PressableScale>
          );
        })}
      </View>
    </Sheet>
  );
}
