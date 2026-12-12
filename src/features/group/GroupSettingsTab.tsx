import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { addMember, createFriend, deleteGroup, removeMember, setGroupArchived, updateMember } from '@/data/repos';
import { activeFriends, archiveGroupBlocker, deleteGroupBlocker } from '@/data/select';
import { useAppData } from '@/data/useData';
import type { Expense, Group, GroupMember } from '@/domain/types';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Field } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, UserPlus } from '@/ui/Icon';
import { LinkRow, Stepper } from '@/ui/Inputs';
import { PressableScale } from '@/ui/PressableScale';
import { SectionLabel } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

/** Asks the person to type a name before something that can't be undone. */
export function TypeToConfirm({ visible, onClose, title, message, word, confirmLabel, onConfirm }: { visible: boolean; onClose: () => void; title: string; message: string; word: string; confirmLabel: string; onConfirm: () => Promise<void> | void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) setText('');
  }
  const ok = text.trim().toLowerCase() === word.trim().toLowerCase();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      footer={
        <Button
          label={confirmLabel}
          kind="danger"
          size="lg"
          disabled={!ok}
          busy={busy}
          onPress={async () => {
            setBusy(true);
            try {
              await onConfirm();
            } catch {
              haptic.warn();
              toast('That didn’t work. Please try again.');
            } finally {
              setBusy(false);
            }
          }}
        />
      }
    >
      <Text>{message}</Text>
      <Field label={`Type “${word}” to confirm`} value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} />
    </Sheet>
  );
}

/** Members and their default weights, group details, archive, sharing and delete. */
export function GroupSettingsTab({ group, members, expenses, onEdit, sharing }: { group: Group; members: GroupMember[]; expenses: Expense[]; onEdit: () => void; sharing?: ReactNode }) {
  const { c } = useTheme();
  const data = useAppData();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const archiveBlocker = data ? archiveGroupBlocker(data, group.id) : null;
  const deleteBlocker = data ? deleteGroupBlocker(data, group.id) : null;
  const friends = data ? activeFriends(data) : [];
  const linked = new Set(members.map((m) => m.linkedFriendId).filter(Boolean));
  const addable = friends.filter((f) => !linked.has(f.id));
  const used = (id: string) => expenses.some((e) => !e.deletedAt && (e.payers.some((p) => p.memberId === id) || e.splits.some((s) => s.memberId === id)));

  const addNew = async () => {
    const n = newName.trim();
    if (!n) return;
    const made = await createFriend({ name: n, defaultCurrency: group.currency });
    if (!made.ok) return toast(made.reason);
    await addMember(group.id, { displayName: made.value.name, kind: 'friend', linkedFriendId: made.value.id });
    setNewName('');
    haptic.success();
    toast(`Added ${n}`);
  };

  return (
    <View style={{ gap: space.md }}>
      <SectionLabel right={<Button label={adding ? 'Done' : 'Add someone'} kind="ghost" size="sm" onPress={() => setAdding((v) => !v)} />}>{`Members (${members.length})`}</SectionLabel>
      <Text variant="caption" tone="muted">
        The number is each person’s usual weight when you split by shares. Use 2 for a couple, 1 for one person, or 0 to leave someone out by default.
      </Text>
      <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
        {members.map((m, i) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
            <Avatar name={m.displayName} size={34} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {m.displayName}
              </Text>
              {m.kind === 'you' && m.displayName === 'You' ? null : (
                <Text variant="caption" tone="muted">
                  {m.kind === 'you' ? 'You' : m.role === 'owner' ? 'Owner' : 'Friend'}
                </Text>
              )}
            </View>
            <Stepper label={`${m.displayName}'s weight`} value={m.defaultWeight ?? 1} onChange={(v) => void updateMember(m.id, { defaultWeight: v })} />
            {m.kind !== 'you' && !used(m.id) ? (
              <PressableScale
                accessibilityLabel={`Remove ${m.displayName}`}
                onPress={async () => {
                  if (!(await confirm({ title: `Remove ${m.displayName} from ${group.name}?`, confirmLabel: 'Remove', destructive: true }))) return;
                  await removeMember(m.id);
                  toast(`Removed ${m.displayName}`);
                }}
                style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
              >
                <Trash2 size={18} color={c.mutedFg} />
              </PressableScale>
            ) : null}
          </View>
        ))}
      </View>
      {adding ? (
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Field label="New person" value={newName} onChangeText={setNewName} placeholder="Name" onSubmitEditing={() => void addNew()} returnKeyType="done" autoFocus />
            </View>
            <PressableScale accessibilityLabel="Add" onPress={() => void addNew()} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Plus size={22} color={c.primary} />
            </PressableScale>
          </View>
          {addable.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {addable.map((f) => (
                <PressableScale
                  key={f.id}
                  onPress={async () => {
                    await addMember(group.id, { displayName: f.name, kind: 'friend', linkedFriendId: f.id });
                    haptic.light();
                    toast(`Added ${f.name}`);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.muted }}
                >
                  <UserPlus size={14} color={c.fg} />
                  <Text variant="label">{f.name}</Text>
                </PressableScale>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <SectionLabel>Group</SectionLabel>
      <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, paddingHorizontal: space.md }}>
        <LinkRow label="Edit name, picture and currency" icon={<Pencil size={18} color={c.fg} />} onPress={onEdit} />
        <LinkRow
          label={group.archived ? 'Bring back from archive' : 'Archive group'}
          hint={!group.archived ? (archiveBlocker ?? 'Hides it from your lists. Nothing is deleted.') : undefined}
          icon={group.archived ? <ArchiveRestore size={18} color={c.fg} /> : <Archive size={18} color={c.fg} />}
          onPress={async () => {
            if (!group.archived && archiveBlocker) return toast(archiveBlocker);
            const res = await setGroupArchived(group.id, !group.archived);
            if (!res.ok) return toast(res.reason);
            haptic.light();
            toast(group.archived ? 'Back in your groups' : 'Archived');
          }}
        />
      </View>

      {sharing}

      <View style={{ borderWidth: 1, borderColor: c.debtSoft, borderRadius: radius.lg, padding: space.md, gap: space.sm }}>
        <Text variant="bodyStrong" tone="debt">
          Delete group
        </Text>
        <Text variant="caption" tone="muted">
          {deleteBlocker ?? 'Deletes the group and all its expenses. Only a backup can bring it back.'}
        </Text>
        <Button label="Delete group" kind="danger" size="sm" icon={<Trash2 size={15} color={c.debt} />} disabled={deleteBlocker !== null} onPress={() => setDeleting(true)} />
      </View>
      <TypeToConfirm
        visible={deleting}
        onClose={() => setDeleting(false)}
        title={`Delete ${group.name}?`}
        message={group.tier === 'shared' ? `This deletes the group and its ${expenses.length} expenses for everyone in it.` : `This deletes the group and its ${expenses.length} expenses.`}
        word={group.name}
        confirmLabel="Delete group"
        onConfirm={async () => {
          await deleteGroup(group.id);
          setDeleting(false);
          toast(`Deleted ${group.name}`);
          router.back();
        }}
      />
    </View>
  );
}
