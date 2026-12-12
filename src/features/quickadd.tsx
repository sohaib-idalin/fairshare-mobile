import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { create } from 'zustand';
import { activeFriends, activeGroups, combinedNetFor, groupMembers } from '@/data/select';
import { useAppData } from '@/data/useData';
import { formatMinor } from '@/domain/money';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { ChevronRight, UserPlus, UsersRound } from '@/ui/Icon';
import { SearchBox } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { ExpenseEditor } from '@/features/expense/ExpenseEditor';
import { FriendFormSheet } from '@/features/friend/FriendSheets2';
import { TransactionEditor } from '@/features/friend/TransactionEditor';
import { GroupFormSheet } from '@/features/GroupSheets';

/** The quick-add flows, shared by the home screen and search. A picker asks
 *  "which friend / which group" before the form opens. */
export type QuickAddFlow = 'pickFriend' | 'pickGroup' | 'newFriend' | 'newGroup' | 'txn' | 'expense';

interface QuickAddState {
  flow: QuickAddFlow | null;
  /** Kept after closing so the form can animate out with its content. */
  friendId: string | null;
  groupId: string | null;
  open: (flow: QuickAddFlow, ids?: { friendId?: string; groupId?: string }) => void;
  close: () => void;
}

export const useQuickAdd = create<QuickAddState>((set) => ({
  flow: null,
  friendId: null,
  groupId: null,
  open: (flow, ids) => set((s) => ({ flow, friendId: ids?.friendId ?? s.friendId, groupId: ids?.groupId ?? s.groupId })),
  close: () => set({ flow: null }),
}));

/** A group's emoji, or a people icon, in a soft circle. */
export function GroupIcon({ emoji, size = 44 }: { emoji?: string | null | undefined; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      {emoji ? <Text variant="heading">{emoji}</Text> : <UsersRound size={size / 2} color={c.primary} />}
    </View>
  );
}

interface PickItem {
  id: string;
  name: string;
  subtitle: string;
  leading: React.ReactNode;
}

function balanceText(map: Record<string, number>, name: string): string {
  const parts = Object.entries(map).filter(([, v]) => v !== 0);
  if (!parts.length) return 'All square';
  const owed = parts.filter(([, v]) => v > 0).map(([cur, v]) => formatMinor(v, cur));
  const owe = parts.filter(([, v]) => v < 0).map(([cur, v]) => formatMinor(-v, cur));
  if (owed.length && !owe.length) return `${name} owes you ${owed.join(' + ')}`;
  if (owe.length && !owed.length) return `You owe ${owe.join(' + ')}`;
  return 'Mixed balance';
}

function EntityPicker({ visible, onClose, title, items, createLabel, createIcon, emptyLabel, onCreate, onPick }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  items: PickItem[];
  createLabel: string;
  createIcon: React.ReactNode;
  emptyLabel: string;
  onCreate: () => void;
  onPick: (id: string) => void;
}) {
  const { c } = useTheme();
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(false);
  if (visible !== shown) {
    setShown(visible);
    if (visible) setQuery('');
  }
  const q = query.trim().toLowerCase();
  const list = q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
  return (
    <Sheet visible={visible} onClose={onClose} title={title} footer={<Button kind="tonal" label={createLabel} icon={createIcon} onPress={onCreate} />}>
      {items.length > 6 ? <SearchBox value={query} onChangeText={setQuery} placeholder="Search" /> : null}
      <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
        {items.length === 0 ? (
          <Text tone="muted" center style={{ paddingVertical: space.lg }}>
            {emptyLabel}
          </Text>
        ) : list.length === 0 ? (
          <Text tone="muted" center style={{ paddingVertical: space.lg }}>
            Nothing matches “{query.trim()}”.
          </Text>
        ) : (
          list.map((i) => (
            <PressableScale
              key={i.id}
              onPress={() => onPick(i.id)}
              accessibilityRole="button"
              accessibilityLabel={`${i.name}, ${i.subtitle}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, paddingHorizontal: space.xs, borderRadius: radius.md }}
            >
              {i.leading}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {i.name}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {i.subtitle}
                </Text>
              </View>
              <ChevronRight size={18} color={c.mutedFg} />
            </PressableScale>
          ))
        )}
      </ScrollView>
    </Sheet>
  );
}

/** Renders every quick-add sheet once, at the app root. */
export function QuickAddHost() {
  const data = useAppData();
  const { c } = useTheme();
  const { flow, friendId, groupId, open, close } = useQuickAdd();
  if (!data) return null;
  const friend = friendId ? data.friends.find((f) => f.id === friendId && !f.deletedAt) : undefined;
  const group = groupId ? data.groups.find((g) => g.id === groupId && !g.deletedAt) : undefined;

  return (
    <>
      <EntityPicker
        visible={flow === 'pickFriend'}
        onClose={close}
        title="Add a transaction with…"
        createLabel="New friend"
        createIcon={<UserPlus size={18} color={c.primary} />}
        emptyLabel="No friends yet. Add one to start."
        onCreate={() => open('newFriend')}
        onPick={(id) => open('txn', { friendId: id })}
        items={activeFriends(data).map((f) => ({
          id: f.id,
          name: f.name,
          subtitle: balanceText(combinedNetFor(data, f.id), f.name),
          leading: <Avatar name={f.name} color={f.avatarColor} size={40} />,
        }))}
      />
      <EntityPicker
        visible={flow === 'pickGroup'}
        onClose={close}
        title="Add an expense to…"
        createLabel="New group"
        createIcon={<UsersRound size={18} color={c.primary} />}
        emptyLabel="No groups yet. Create one to split bills."
        onCreate={() => open('newGroup')}
        onPick={(id) => open('expense', { groupId: id })}
        items={activeGroups(data).map((g) => ({
          id: g.id,
          name: g.name,
          subtitle: `${groupMembers(data, g.id).length} people`,
          leading: <GroupIcon emoji={g.emoji} size={40} />,
        }))}
      />
      <FriendFormSheet visible={flow === 'newFriend'} onClose={close} onCreated={(f) => open('txn', { friendId: f.id })} />
      <GroupFormSheet
        visible={flow === 'newGroup'}
        onClose={close}
        onCreated={(g) => {
          close();
          router.push(`/group/${g.id}`);
        }}
      />
      {friend ? <TransactionEditor visible={flow === 'txn'} onClose={close} friend={friend} /> : null}
      {group ? <ExpenseEditor visible={flow === 'expense'} onClose={close} group={group} /> : null}
    </>
  );
}
