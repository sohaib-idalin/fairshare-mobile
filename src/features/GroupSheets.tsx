import { useState } from 'react';
import { View } from 'react-native';
import { createFriend, createGroup, groupNameConflict, updateGroup, type MemberInput } from '@/data/repos';
import { activeFriends } from '@/data/select';
import { useAppData } from '@/data/useData';
import type { Group } from '@/domain/types';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { Check, Plus, X } from '@/ui/Icon';
import { CurrencyField, SearchBox } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

export const GROUP_EMOJIS = ['🏖️', '🏠', '🍽️', '✈️', '🎉', '⛰️', '🚗', '🛒', '☕', '🎬', '💼', '🏝️'];

/** A person you can tick on or off. */
export function PickChip({ name, color, on, onPress, badge }: { name: string; color?: string | undefined; on: boolean; onPress: () => void; badge?: string }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={name}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: on ? c.primarySoft : c.muted, borderWidth: 1.5, borderColor: on ? c.primary : 'transparent' }}
    >
      <Avatar name={name} color={color} size={28} />
      <Text variant="label">{name}</Text>
      {badge ? (
        <Text variant="caption" tone="primary">
          {badge}
        </Text>
      ) : null}
      {on ? <Check size={16} color={c.primary} /> : null}
    </PressableScale>
  );
}

/**
 * Create a group, or edit one's name, emoji and currency. When creating you
 * can tick existing friends and type new names; each new name becomes a friend.
 */
export function GroupFormSheet({ visible, onClose, editing, onCreated }: { visible: boolean; onClose: () => void; editing?: Group; onCreated?: (g: Group) => void }) {
  const data = useAppData();
  const { c } = useTheme();
  const { defaultCurrency, displayName } = useSettings();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(GROUP_EMOJIS[0]!);
  const [currency, setCurrency] = useState(defaultCurrency);
  const [picked, setPicked] = useState<string[]>([]);
  const [newNames, setNewNames] = useState<string[]>([]);
  const [newName, setNewName] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) {
      setName(editing?.name ?? '');
      setEmoji(editing?.emoji ?? GROUP_EMOJIS[0]!);
      setCurrency(editing?.currency ?? defaultCurrency);
      setPicked([]);
      setNewNames([]);
      setNewName('');
      setQuery('');
      setError(null);
    }
  }
  const friends = data ? activeFriends(data) : [];
  const q = query.trim().toLowerCase();
  const shownFriends = q ? friends.filter((f) => f.name.toLowerCase().includes(q)) : friends;

  const addName = () => {
    const n = newName.trim();
    if (!n) return;
    const existing = friends.find((f) => f.name.toLowerCase() === n.toLowerCase());
    if (existing) {
      if (!picked.includes(existing.id)) setPicked((p) => [...p, existing.id]);
    } else if (!newNames.some((x) => x.toLowerCase() === n.toLowerCase())) {
      setNewNames((a) => [...a, n]);
    }
    setNewName('');
    haptic.tap();
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Give the group a name');
    if (trimmed.length > 60) return setError('Keep the name under 60 letters');
    setBusy(true);
    try {
      if (editing) {
        const res = await updateGroup(editing.id, { name: trimmed, emoji, currency });
        if (!res.ok) return setError(res.reason);
        haptic.success();
        toast('Group updated');
        onClose();
        return;
      }
      // Check the name before making any friends, so a clash leaves nothing behind.
      const clash = await groupNameConflict(trimmed);
      if (clash) return setError(clash);
      const members: MemberInput[] = friends.filter((f) => picked.includes(f.id)).map((f) => ({ displayName: f.name, kind: 'friend', linkedFriendId: f.id }));
      for (const n of newNames) {
        const made = await createFriend({ name: n, defaultCurrency: currency });
        if (!made.ok) return setError(made.reason);
        members.push({ displayName: made.value.name, kind: 'friend', linkedFriendId: made.value.id });
      }
      const res = await createGroup({ name: trimmed, emoji, currency, members }, displayName || 'You');
      if (!res.ok) return setError(res.reason);
      haptic.success();
      toast(`Created ${res.value.name}`);
      onClose();
      onCreated?.(res.value);
    } catch {
      haptic.warn();
      toast('Couldn’t save the group. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const count = picked.length + newNames.length;

  return (
    <Sheet visible={visible} onClose={onClose} title={editing ? 'Edit group' : 'New group'} footer={<Button label={editing ? 'Save' : count ? `Create group of ${count + 1}` : 'Create group'} onPress={() => void save()} busy={busy} size="lg" />}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-end' }}>
        <View style={{ width: 56, height: 56, borderRadius: radius.md, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 28 }}>{emoji}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Group name" value={name} onChangeText={(t) => (setName(t.slice(0, 60)), setError(null))} placeholder="Marrakech trip" error={error} autoFocus={!editing} />
        </View>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Group picture" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {GROUP_EMOJIS.map((e) => (
          <PressableScale
            key={e}
            accessibilityRole="radio"
            accessibilityState={{ selected: emoji === e }}
            accessibilityLabel={e}
            onPress={() => (setEmoji(e), haptic.tap())}
            style={{ width: 44, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: emoji === e ? c.primarySoft : c.muted, borderWidth: 2, borderColor: emoji === e ? c.primary : 'transparent' }}
          >
            <Text style={{ fontSize: 22 }}>{e}</Text>
          </PressableScale>
        ))}
      </View>
      <CurrencyField label="Currency" value={currency} onChange={setCurrency} hint={editing ? 'New expenses start in this currency' : undefined} />
      {!editing ? (
        <View style={{ gap: space.sm }}>
          <Text variant="label" tone="muted">
            Who’s in it besides you
          </Text>
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Field label="Add someone new" value={newName} onChangeText={setNewName} placeholder="Name" onSubmitEditing={addName} returnKeyType="done" />
            </View>
            <PressableScale accessibilityLabel="Add this person" onPress={addName} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Plus size={22} color={c.primary} />
            </PressableScale>
          </View>
          {newNames.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {newNames.map((n) => (
                <PressableScale
                  key={n}
                  accessibilityLabel={`Remove ${n}`}
                  onPress={() => setNewNames((a) => a.filter((x) => x !== n))}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 6, paddingRight: 10, borderRadius: 999, backgroundColor: c.primarySoft, borderWidth: 1.5, borderColor: c.primary }}
                >
                  <Avatar name={n} size={28} />
                  <Text variant="label">{n}</Text>
                  <Text variant="caption" tone="primary">
                    new
                  </Text>
                  <X size={14} color={c.primary} />
                </PressableScale>
              ))}
            </View>
          ) : null}
          {friends.length > 8 ? <SearchBox value={query} onChangeText={setQuery} placeholder="Find a friend" /> : null}
          {friends.length === 0 && newNames.length === 0 ? (
            <Text variant="caption" tone="muted">
              Type a name above to add someone. They’ll be saved as a friend too.
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {shownFriends.map((f) => (
                <PickChip key={f.id} name={f.name} color={f.avatarColor} on={picked.includes(f.id)} onPress={() => setPicked((p) => (p.includes(f.id) ? p.filter((x) => x !== f.id) : [...p, f.id]))} />
              ))}
            </View>
          )}
        </View>
      ) : null}
    </Sheet>
  );
}

/** Kept for older call sites. */
export const NewGroupSheet = GroupFormSheet;
