import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { logActivity } from '@/data/activity';
import { createFriend, mergeFriends, updateFriend } from '@/data/repos';
import { activeFriends, combinedNetFor } from '@/data/select';
import type { AppData } from '@/data/useData';
import { mergeCurrencyMaps, nonZero, type CurrencyMap } from '@/domain/balance';
import { toDecimalString } from '@/domain/money';
import type { Friend } from '@/domain/types';
import { publicOrigin } from '@/cloud/config';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Chip';
import { Field } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { ChevronLeft, Copy, GitMerge, Send } from '@/ui/Icon';
import { BalanceLines } from '@/ui/Money';
import { CurrencyField, SearchBox } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { copyLink, shareLink } from '@/features/cloud/linkActions';

/** Add or edit a friend: name, usual currency, phone and a note. */
export function FriendFormSheet({ visible, onClose, editing, onCreated }: { visible: boolean; onClose: () => void; editing?: Friend | undefined; onCreated?: (f: Friend) => void }) {
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  if (visible !== shown) {
    setShown(visible);
    if (visible) {
      setName(editing?.name ?? '');
      setCurrency(editing?.defaultCurrency ?? defaultCurrency);
      setPhone(editing?.phone ?? '');
      setNote(editing?.note ?? '');
      setError(null);
    }
  }
  const save = async () => {
    const n = name.trim();
    if (!n) return setError('Enter a name');
    setBusy(true);
    try {
      const input = { name: n, defaultCurrency: currency, ...(note.trim() ? { note: note.trim() } : {}), ...(phone.trim() ? { phone: phone.trim() } : {}) };
      if (editing) {
        const res = await updateFriend(editing.id, { ...input, note: note.trim() || undefined, phone: phone.trim() || undefined } as typeof input);
        if (!res.ok) return setError(res.reason);
        toast('Friend updated');
      } else {
        const res = await createFriend(input);
        if (!res.ok) return setError(res.reason);
        toast(`Added ${res.value.name}`);
        haptic.success();
        onClose();
        // After closing, so a follow-up sheet opened here stays open.
        onCreated?.(res.value);
        return;
      }
      haptic.success();
      onClose();
    } catch {
      haptic.warn();
      toast('Couldn’t save the friend. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={editing ? 'Edit friend' : 'Add a friend'} footer={<Button label={editing ? 'Save' : 'Add friend'} size="lg" busy={busy} onPress={() => void save()} />}>
      <Field label="Name" value={name} maxLength={60} onChangeText={(t) => (setName(t), setError(null))} autoFocus={!editing} placeholder="Sara" error={error} />
      <CurrencyField value={currency} onChange={setCurrency} hint="Used first when you add something with them" />
      <Field label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+212…" />
      <Field label="Note (optional)" value={note} onChangeText={(t) => setNote(t.slice(0, 500))} multiline style={{ minHeight: 72, textAlignVertical: 'top', paddingTop: 12 }} />
    </Sheet>
  );
}

type Tone = 'friendly' | 'neutral';
const TEMPLATES: Record<Tone, string> = {
  friendly: 'Hi {name}! Just a friendly nudge about the {amount} {currency} between us. No rush, whenever works. {link}',
  neutral: 'Hi {name}, a quick reminder about an open balance of {amount} {currency}. Thanks! {link}',
};

/** Writes a reminder and hands it to the share sheet (WhatsApp, SMS, email). */
export function ReminderSheet({ visible, onClose, friend, net }: { visible: boolean; onClose: () => void; friend: Friend; net: CurrencyMap }) {
  const { c } = useTheme();
  const [tone, setTone] = useState<Tone>('friendly');
  const [text, setText] = useState(TEMPLATES.friendly);
  const owed = useMemo(() => {
    let best: { currency: string; minor: number } | null = null;
    for (const [currency, minor] of Object.entries(net)) if (minor > 0 && (!best || minor > best.minor)) best = { currency, minor };
    return best;
  }, [net]);
  // A shared friend has a page they can open too; otherwise leave the link out.
  const origin = publicOrigin();
  const link = friend.tier === 'shared' && origin ? `${origin}/friends/${friend.id}` : '';
  const resolved = text
    .replaceAll('{name}', friend.name)
    .replaceAll('{amount}', owed ? toDecimalString(owed.minor, owed.currency) : '')
    .replaceAll('{currency}', owed?.currency ?? '')
    .replaceAll('{link}', link)
    .replace(/\s+/g, ' ')
    .trim();

  const done = (how: string) => {
    void logActivity({ kind: 'reminder.sent', title: `Reminder sent to ${friend.name}`, ...(owed ? { amountMinor: owed.minor, currency: owed.currency } : {}), link: `/friends/${friend.id}` });
    toast(how);
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Remind ${friend.name}`}
      footer={
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label="Copy" kind="ghost" size="lg" icon={<Copy size={18} color={c.primary} />} onPress={() => void copyLink(resolved).then(() => done('Reminder copied'))} />
          <View style={{ flex: 1 }}>
            <Button label="Share" size="lg" icon={<Send size={18} color={c.primaryFg} />} onPress={() => void shareLink(resolved, `Reminder for ${friend.name}`).then(() => done('Reminder ready to send'))} />
          </View>
        </View>
      }
    >
      <Segmented
        label="Tone"
        value={tone}
        onChange={(t) => {
          setTone(t);
          setText(TEMPLATES[t]);
        }}
        options={[
          { value: 'friendly', label: 'Friendly' },
          { value: 'neutral', label: 'Neutral' },
        ]}
      />
      <Field label="Message" hint="Placeholders: {name} {amount} {currency} {link}" value={text} onChangeText={setText} multiline style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }} />
      <Text variant="label" tone="muted">
        Preview
      </Text>
      <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.muted, padding: space.md }}>
        <Text>{resolved}</Text>
      </View>
      <Text variant="caption" tone="muted">
        This opens your share sheet. Nothing is sent from a server.
      </Text>
    </Sheet>
  );
}

/** Merge another friend into this one: all their history moves here. */
export function MergeFriendSheet({ visible, onClose, friend, data }: { visible: boolean; onClose: () => void; friend: Friend; data: AppData }) {
  const { c } = useTheme();
  const [query, setQuery] = useState('');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [keep, setKeep] = useState<'current' | 'picked'>('current');
  const [busy, setBusy] = useState(false);
  const candidates = activeFriends(data).filter((f) => f.id !== friend.id);
  const filtered = candidates.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));
  const picked = candidates.find((f) => f.id === pickedId) ?? null;
  const reset = () => {
    setPickedId(null);
    setQuery('');
    setKeep('current');
  };
  const close = () => {
    reset();
    onClose();
  };
  const preview = picked
    ? {
        txns: data.transactions.filter((t) => !t.deletedAt && t.friendId === picked.id).length,
        links: data.members.filter((m) => m.linkedFriendId === picked.id && !m.deletedAt).length,
        merged: nonZero(mergeCurrencyMaps(combinedNetFor(data, friend.id), combinedNetFor(data, picked.id))),
      }
    : null;
  const survivorName = keep === 'picked' && picked ? picked.name : friend.name;
  const merge = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      const res = await mergeFriends(friend.id, picked.id, survivorName);
      if (!res.ok) {
        toast(res.reason);
        return;
      }
      haptic.success();
      toast(`Merged into ${survivorName}`);
      close();
    } catch {
      haptic.warn();
      toast('Couldn’t merge them. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={close} title="Merge a duplicate" footer={picked ? <Button label="Merge" size="lg" busy={busy} icon={<GitMerge size={18} color={c.primaryFg} />} onPress={() => void merge()} /> : null}>
      <Text tone="muted">Pick a duplicate of {friend.name}. Its transactions and group links move here, and the duplicate goes to Trash, where you can restore it.</Text>
      {!picked ? (
        <>
          {candidates.length > 6 ? <SearchBox value={query} onChangeText={setQuery} placeholder="Search friends" /> : null}
          {filtered.map((f) => (
            <PressableScale
              key={f.id}
              onPress={() => setPickedId(f.id)}
              accessibilityRole="button"
              accessibilityLabel={`Merge ${f.name}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.border }}
            >
              <Avatar name={f.name} color={f.avatarColor} size={32} />
              <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                {f.name}
              </Text>
            </PressableScale>
          ))}
          {filtered.length === 0 ? <Text tone="muted" center>{candidates.length === 0 ? 'No other friends to merge.' : `No friends match “${query}”.`}</Text> : null}
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.md, borderRadius: radius.md, backgroundColor: c.muted }}>
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Avatar name={picked.name} color={picked.avatarColor} size={40} />
              <Text variant="caption" numberOfLines={1}>
                {picked.name}
              </Text>
            </View>
            <GitMerge size={20} color={c.primary} />
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Avatar name={friend.name} color={friend.avatarColor} size={40} />
              <Text variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
                {friend.name}
              </Text>
            </View>
          </View>
          {preview ? (
            <View style={{ gap: 6, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.border }}>
              <Row label="Transactions moved" value={String(preview.txns)} />
              <Row label="Group links moved" value={String(preview.links)} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text tone="muted">Balance after</Text>
                <BalanceLines map={preview.merged} />
              </View>
            </View>
          ) : null}
          <Text variant="label">Keep which name?</Text>
          <ChipRow>
            <Chip label={friend.name} active={keep === 'current'} onPress={() => setKeep('current')} />
            <Chip label={picked.name} active={keep === 'picked'} onPress={() => setKeep('picked')} />
          </ChipRow>
          <Button label="Pick someone else" kind="ghost" icon={<ChevronLeft size={18} color={c.primary} />} onPress={() => setPickedId(null)} />
        </>
      )}
    </Sheet>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text tone="muted">{label}</Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}
