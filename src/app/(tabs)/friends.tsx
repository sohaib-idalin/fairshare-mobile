import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Archive, ArrowDownUp, ArrowLeftRight, Check, HandCoins, Pin, PinOff, Search, Trash2, UserPlus, Users } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { Chip, EmptyState } from '@/ui/Controls';
import { Button, IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { Avatar } from '@/ui/Avatar';
import { BalanceLines, NetTotal, balanceSentence, compactSigned } from '@/ui/Money';
import { SearchField } from '@/ui/SearchField';
import { MenuSheet } from '@/ui/MenuSheet';
import { SwipeRow } from '@/ui/SwipeRow';
import { SelectionBar } from '@/ui/SelectionBar';
import { useBackWhile } from '@/ui/useBackWhile';
import { Collapsible } from '@/ui/Collapsible';
import { ConfirmDialog } from '@/ui/Dialog';
import { useToast } from '@/ui/Toast';
import { Pressable } from '@/ui/Pressable';
import { ListRow } from '@/ui/ListRow';
import { useAppData } from '@/data/useData';
import { activeFriends, archivedFriends, combinedNetFor, directNetFor, directOnlyTotals, friendGroupDerived, groupsSurfacedTotals } from '@/data/select';
import { deleteFriend, restoreFriend, setFriendArchived, updateFriend } from '@/data/repos';
import { magnitudeIn } from '@/domain/rates';
import type { CurrencyMap } from '@/domain/balance';
import { useListPref, useSettings } from '@/features/settings/store';
import { useQuickAdd } from '@/features/quickadd/store';
import { FriendRow } from '@/features/friends/FriendRow';

type Sort = 'balance' | 'name' | 'recent';
type Filter = 'all' | 'owesMe' | 'iOwe';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'balance', label: 'Balance' },
  { value: 'name', label: 'Name' },
  { value: 'recent', label: 'Recent' },
];

export default function Friends() {
  const data = useAppData();
  const toast = useToast();
  const quickAdd = useQuickAdd((s) => s.open);
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const rates = useSettings((s) => s.rates);
  const convert = useSettings((s) => s.convertTotals);
  const [sort, setSort] = useListPref<Sort>('friends.sort', 'balance');
  const [filter, setFilter] = useListPref<Filter>('friends.filter', 'all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const endSelection = useCallback(() => setSelected(null), []);
  useBackWhile(!!selected, endSelection);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const sortSheet = useRef<BottomSheetModal>(null);

  const friends = activeFriends(data);
  const archived = archivedFriends(data);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = activeFriends(data).map((f) => {
      const net = combinedNetFor(data, f.id);
      const direct = directNetFor(data, f.id);
      const derived = friendGroupDerived(data, f.id);
      const groups: CurrencyMap = {};
      for (const d of derived) for (const [c, v] of Object.entries(d.net)) groups[c] = (groups[c] ?? 0) + v;
      return { friend: f, net, direct, groups, hasGroup: derived.length > 0, mag: magnitudeIn(net, defaultCurrency, rates) };
    });
    return list
      .filter((r) => (q ? r.friend.name.toLowerCase().includes(q) : true))
      .filter((r) => (filter === 'owesMe' ? Object.values(r.net).some((v) => v > 0) : filter === 'iOwe' ? Object.values(r.net).some((v) => v < 0) : true))
      .sort((a, b) => {
        if (a.friend.pinned !== b.friend.pinned) return a.friend.pinned ? -1 : 1;
        if (sort === 'name') return a.friend.name.localeCompare(b.friend.name);
        if (sort === 'recent') return b.friend.updatedAt - a.friend.updatedAt;
        return b.mag - a.mag;
      });
  }, [data, query, filter, sort, defaultCurrency, rates]);

  const totals = useMemo(() => {
    const withFriends = directOnlyTotals(data);
    const inGroups = groupsSurfacedTotals(data);
    const all: CurrencyMap = {};
    for (const m of [withFriends, inGroups]) for (const [c, v] of Object.entries(m)) all[c] = (all[c] ?? 0) + v;
    return { withFriends, inGroups, all };
  }, [data]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size ? next : null;
    });

  const bulkArchive = async () => {
    const ids = [...(selected ?? [])];
    let done = 0;
    let reason = '';
    for (const id of ids) {
      const res = await setFriendArchived(id, true);
      if (res.ok) done++;
      else reason ||= res.reason;
    }
    setSelected(null);
    if (done === 0) toast(reason || 'Nothing could be archived.');
    else toast(done < ids.length ? `Archived ${done} · ${ids.length - done} couldn't be archived yet` : `Archived ${done}`);
  };

  const bulkDelete = async () => {
    setConfirmDelete(false);
    const ids = [...(selected ?? [])];
    const deleted: string[] = [];
    let reason = '';
    for (const id of ids) {
      const res = await deleteFriend(id);
      if (res.ok) deleted.push(id);
      else reason ||= res.reason;
    }
    setSelected(null);
    if (deleted.length === 0) return toast(reason || 'Nothing could be deleted.');
    const skipped = ids.length - deleted.length;
    toast(`Deleted ${deleted.length} ${deleted.length === 1 ? 'friend' : 'friends'}${skipped ? ` · ${skipped} still in a group` : ''}`, {
      undo: () => {
        void (async () => {
          let blocked = 0;
          for (const id of deleted) if (!(await restoreFriend(id)).ok) blocked++;
          if (blocked) toast(`${blocked} couldn't be restored. The name is in use again.`);
        })();
      },
    });
  };

  const count = selected?.size ?? 0;

  return (
    <View className="flex-1 bg-bg">
      {selected ? (
        <SelectionBar
          count={count}
          onCancel={() => setSelected(null)}
          actions={
            <>
              <IconButton icon={Archive} label="Archive selected" onPress={() => void bulkArchive()} testID="friends-archive" />
              <IconButton icon={Trash2} label="Delete selected" tone="debt" onPress={() => setConfirmDelete(true)} testID="friends-delete" />
            </>
          }
        />
      ) : (
        <TopBar
          large
          title="Friends"
          actions={
            friends.length > 0 ? (
              <IconButton icon={Search} label="Search everything" onPress={() => router.push('/search')} testID="friends-search" />
            ) : null
          }
        />
      )}
      <Screen>
        {friends.length === 0 && archived.length === 0 ? (
          <EmptyState icon={Users} title="Track who owes what" body="Add a friend to start recording money you lend, borrow and split.">
            <Button label="Add your first friend" icon={UserPlus} onPress={() => quickAdd({ type: 'newFriend' })} />
          </EmptyState>
        ) : null}

        {friends.length > 0 ? (
          <>
            <View className="mb-4 overflow-hidden rounded-lg border border-primary/20 bg-primary-soft/25" accessibilityLabel="Balance summary">
              <View className="flex-row items-center justify-between gap-3 px-4 py-3.5">
                <Text variant="label" weight="semibold" tone="primary">
                  Total
                </Text>
                <View className="min-w-0 flex-1">
                  <NetTotal map={totals.all} defaultCurrency={defaultCurrency} rates={rates} convert={convert} emptyLabel="Settled" />
                </View>
              </View>
              <View className="flex-row border-t border-primary/15">
                <View className="flex-1 px-4 py-3">
                  <Text variant="label" tone="muted">
                    With friends
                  </Text>
                  <View className="mt-0.5">
                    <NetTotal map={totals.withFriends} defaultCurrency={defaultCurrency} rates={rates} convert={convert} variant="title" align="left" emptyLabel="—" />
                  </View>
                </View>
                <View className="flex-1 border-l border-primary/15 px-4 py-3">
                  <Text variant="label" tone="muted">
                    In groups
                  </Text>
                  <View className="mt-0.5">
                    <NetTotal map={totals.inGroups} defaultCurrency={defaultCurrency} rates={rates} convert={convert} variant="title" align="left" emptyLabel="—" />
                  </View>
                </View>
              </View>
            </View>

            <View className="mb-3">
              <SearchField value={query} onChange={setQuery} placeholder="Search friends" testID="friends-query" />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 pb-1" className="-mx-4 mb-2 px-4">
              <Chip label="All" icon={filter === 'all' ? Check : undefined} selected={filter === 'all'} onPress={() => setFilter('all')} />
              <Chip label="Owes me" icon={filter === 'owesMe' ? Check : undefined} selected={filter === 'owesMe'} onPress={() => setFilter('owesMe')} />
              <Chip label="I owe" icon={filter === 'iOwe' ? Check : undefined} selected={filter === 'iOwe'} onPress={() => setFilter('iOwe')} />
              <View className="w-2" />
              <Chip label={SORTS.find((s) => s.value === sort)!.label} icon={ArrowDownUp} onPress={() => sortSheet.current?.present()} />
            </ScrollView>

            <View className="mb-2 min-h-10 flex-row items-center justify-between">
              <Text variant="label" tone="muted" weight="normal">
                {rows.length} {rows.length === 1 ? 'friend' : 'friends'}
              </Text>
              <Pressable onPress={() => setSelected((s) => (s ? null : new Set()))} hitSlop={10} accessibilityRole="button" testID="friends-select">
                <Text variant="label" weight="semibold" tone="primary">
                  {selected ? 'Done' : 'Select'}
                </Text>
              </Pressable>
            </View>

            <View className="gap-2">
              {rows.map(({ friend, net, direct, groups, hasGroup }) => {
                const settled = Object.keys(net).length === 0;
                return (
                  <SwipeRow
                    key={friend.id}
                    {...(selected
                      ? {}
                      : {
                          swipeRight: { icon: ArrowLeftRight, label: 'Add', tone: 'primary' as const, onAction: () => quickAdd({ type: 'txn', friendId: friend.id }) },
                          swipeLeft: { icon: HandCoins, label: 'Settle', tone: 'credit' as const, onAction: () => quickAdd({ type: 'settleFriend', friendId: friend.id }) },
                        })}
                  >
                    <FriendRow
                      name={friend.name}
                      color={friend.avatarColor}
                      pinned={friend.pinned}
                      hasGroup={hasGroup}
                      subtitle={settled ? undefined : hasGroup ? `${compactSigned(direct, defaultCurrency, rates)} · ${compactSigned(groups, defaultCurrency, rates)}` : undefined}
                      trailing={<BalanceLines map={net} variant="title" />}
                      selecting={!!selected}
                      selected={!!selected?.has(friend.id)}
                      onPress={() => (selected ? toggle(friend.id) : router.push(`/friend/${friend.id}`))}
                      onLongPress={() => (selected ? toggle(friend.id) : setSelected(new Set([friend.id])))}
                      accessibilityLabel={balanceSentence(net, friend.name)}
                      testID={`friend-row-${friend.name}`}
                      actions={
                        selected ? null : (
                          <IconButton
                            icon={friend.pinned ? PinOff : Pin}
                            label={friend.pinned ? `Unpin ${friend.name}` : `Pin ${friend.name} to the top`}
                            size={36}
                            tone="muted-fg"
                            onPress={() => void updateFriend(friend.id, { pinned: !friend.pinned })}
                          />
                        )
                      }
                    />
                  </SwipeRow>
                );
              })}
              {rows.length === 0 ? (
                <Text tone="muted" className="py-10 text-center">
                  No friends match your filters.
                </Text>
              ) : null}
            </View>
          </>
        ) : null}

        <Collapsible title="Archived" count={archived.length} testID="friends-archived">
          {archived.map((f) => (
            <View key={f.id} className="overflow-hidden rounded-lg border border-border/60 bg-surface">
              <ListRow
                title={f.name}
                subtitle="Archived"
                leading={<Avatar name={f.name} color={f.avatarColor} />}
                onPress={() => router.push(`/friend/${f.id}`)}
                trailing={<Button label="Unarchive" variant="ghost" size="sm" onPress={() => void setFriendArchived(f.id, false)} />}
              />
            </View>
          ))}
        </Collapsible>
      </Screen>

      <MenuSheet
        ref={sortSheet}
        title="Sort friends by"
        items={SORTS.map((s) => ({ key: `sort-${s.value}`, label: s.label, selected: s.value === sort, onPress: () => setSort(s.value) }))}
      />
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${count} ${count === 1 ? 'friend' : 'friends'}?`}
        body="This moves the selected friends and their transactions to Trash. You can undo right after, or restore them from Trash."
        confirmLabel="Delete"
        danger
        onConfirm={() => void bulkDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}
