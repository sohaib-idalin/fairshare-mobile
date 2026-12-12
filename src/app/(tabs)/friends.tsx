import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { deleteFriend, restoreFriend, setFriendArchived, updateFriend } from '@/data/repos';
import { activeFriends, archivedFriends, combinedNetFor, directNetFor, directOnlyTotals, friendGroupDerived, groupsSurfacedTotals } from '@/data/select';
import { useAppData } from '@/data/useData';
import type { CurrencyMap } from '@/domain/balance';
import { magnitudeIn } from '@/domain/rates';
import { ArchivedSection } from '@/features/ArchivedSection';
import { FriendFormSheet } from '@/features/friend/FriendSheets2';
import { ListControls } from '@/features/ListControls';
import { BalanceRow } from '@/features/rows';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { Text as UIText } from '@/components/ui/text';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Empty } from '@/ui/Empty';
import { Archive, Layers, Pin, PinOff, Trash2, UserPlus, Users } from '@/ui/Icon';
import { BalanceLines } from '@/ui/Money';
import { IconButton, Screen } from '@/ui/Screen';
import { ListSkeleton } from '@/ui/Skeleton';
import { SelectionBar, useMultiSelect } from '@/ui/SelectionBar';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

export default function Friends() {
  const data = useAppData();
  const { c } = useTheme();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const rates = useSettings((s) => s.rates);
  const sort = useSettings((s) => s.friendsSort);
  const filter = useSettings((s) => s.friendsFilter);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const sel = useMultiSelect();

  if (!data)
    return (
      <Screen title="Friends">
        <ListSkeleton />
      </Screen>
    );
  const all = activeFriends(data);
  const archived = archivedFriends(data);
  const query = q.trim().toLowerCase();
  const rows = all
    .map((f) => {
      const net = combinedNetFor(data, f.id);
      const derived = friendGroupDerived(data, f.id);
      return { f, net, direct: directNetFor(data, f.id), hasGroup: derived.length > 0, mag: magnitudeIn(net, defaultCurrency, rates) };
    })
    .filter(({ f }) => !query || f.name.toLowerCase().includes(query))
    .filter(({ net }) => (filter === 'owesMe' ? Object.values(net).some((v) => v > 0) : filter === 'iOwe' ? Object.values(net).some((v) => v < 0) : true))
    .sort((a, b) => {
      if (a.f.pinned !== b.f.pinned) return a.f.pinned ? -1 : 1;
      if (sort === 'name') return a.f.name.localeCompare(b.f.name);
      if (sort === 'recent') return b.f.updatedAt - a.f.updatedAt;
      return b.mag - a.mag;
    });
  const totalsFriends = directOnlyTotals(data);
  const totalsGroups = groupsSurfacedTotals(data);
  const global: CurrencyMap = {};
  for (const m of [totalsFriends, totalsGroups]) for (const [cur, v] of Object.entries(m)) global[cur] = (global[cur] ?? 0) + v;
  const selectedFriends = all.filter((f) => sel.has(f.id));
  const allPinned = selectedFriends.length > 0 && selectedFriends.every((f) => f.pinned);

  const bulkPin = async () => {
    for (const f of selectedFriends) await updateFriend(f.id, { pinned: !allPinned });
    toast(allPinned ? 'Unpinned' : 'Pinned to the top');
    sel.clear();
  };
  const bulkArchive = async () => {
    let done = 0;
    let reason = '';
    for (const f of selectedFriends) {
      const res = await setFriendArchived(f.id, true);
      if (res.ok) done++;
      else reason ||= res.reason;
    }
    const skipped = selectedFriends.length - done;
    toast(done === 0 ? reason || 'Nothing could be archived.' : skipped ? `Archived ${done}. ${skipped} couldn’t be archived yet.` : `Archived ${done}`);
    sel.clear();
  };
  const bulkDelete = async () => {
    const n = selectedFriends.length;
    if (!(await confirm({ title: `Delete ${n} ${n === 1 ? 'friend' : 'friends'}?`, message: 'Their direct transactions go too. You can undo right after, or restore them from Trash.', confirmLabel: 'Delete', destructive: true }))) return;
    const deleted: string[] = [];
    let reason = '';
    for (const f of selectedFriends) {
      const res = await deleteFriend(f.id);
      if (res.ok) deleted.push(f.id);
      else reason ||= res.reason;
    }
    sel.clear();
    if (deleted.length === 0) return toast(reason || 'Nothing could be deleted.');
    toast(`Deleted ${deleted.length}`, {
      label: 'Undo',
      run: () =>
        void (async () => {
          for (const id of deleted) await restoreFriend(id);
        })(),
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title="Friends"
        right={
          <IconButton label="Add a friend" onPress={() => setAdding(true)}>
            <UserPlus size={20} color={c.fg} />
          </IconButton>
        }
      >
        {all.length === 0 && archived.length === 0 ? (
          <Empty icon={<Users size={30} color={c.primary} />} title="Track who owes what" body="Add a friend to record money you lend, borrow and split." action={<Button label="Add your first friend" onPress={() => setAdding(true)} />} />
        ) : null}
        {all.length > 0 ? (
          <>
            <View accessibilityLabel="Balance summary" className="overflow-hidden rounded-lg border border-primary/20 bg-primary-soft/25">
              <View className="flex-row items-center justify-between gap-3 px-4 py-3.5">
                <UIText className="text-label font-semibold text-primary">Total</UIText>
                <BalanceLines map={global} variant="heading" emptyLabel="Settled" />
              </View>
              <View className="flex-row border-t border-primary/15">
                <View className="flex-1 px-4 py-3">
                  <UIText className="text-[13px] font-medium text-muted-fg">With friends</UIText>
                  <View className="mt-0.5 items-start">
                    <BalanceLines map={totalsFriends} align="left" emptyLabel="—" />
                  </View>
                </View>
                <View className="w-px bg-primary/15" />
                <View className="flex-1 px-4 py-3">
                  <UIText className="text-[13px] font-medium text-muted-fg">In groups</UIText>
                  <View className="mt-0.5 items-start">
                    <BalanceLines map={totalsGroups} align="left" emptyLabel="—" />
                  </View>
                </View>
              </View>
            </View>
            <ListControls query={q} onQuery={setQ} placeholder="Search friends" filter={filter} onFilter={(friendsFilter) => useSettings.getState().set({ friendsFilter })} sort={sort} onSort={(friendsSort) => useSettings.getState().set({ friendsSort })} />
            {rows.map(({ f, net, hasGroup }, i) => (
              <BalanceRow
                key={f.id}
                index={i}
                name={f.name}
                color={f.avatarColor}
                net={net}
                pinned={f.pinned}
                badge={hasGroup ? <Layers size={13} color={c.mutedFg} accessibilityLabel="Includes group balances" /> : undefined}
                subtitle={Object.keys(net).length === 0 ? 'Settled up' : undefined}
                selecting={sel.active}
                selected={sel.has(f.id)}
                onPress={() => (sel.active ? sel.toggle(f.id) : router.push(`/friend/${f.id}`))}
                onLongPress={() => (sel.active ? sel.toggle(f.id) : sel.start(f.id))}
              />
            ))}
            {rows.length === 0 ? (
              <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl }}>
                <Text tone="muted">No friends match.</Text>
                {filter !== 'all' ? <Button label="Show everyone" kind="tonal" size="sm" onPress={() => useSettings.getState().set({ friendsFilter: 'all' })} /> : null}
              </View>
            ) : (
              <Text variant="caption" tone="muted" center>
                Press and hold a friend to select several.
              </Text>
            )}
          </>
        ) : null}
        <ArchivedSection count={archived.length}>
          {archived.map((f, i) => (
            <BalanceRow key={f.id} index={i} name={f.name} color={f.avatarColor} net={{}} subtitle="Archived · hold to unarchive" onPress={() => router.push(`/friend/${f.id}`)} onLongPress={() => void setFriendArchived(f.id, false).then(() => toast(`${f.name} unarchived`))} />
          ))}
        </ArchivedSection>
      </Screen>
      <SelectionBar sel={sel} total={rows.length} onSelectAll={() => sel.setAll(rows.map((r) => r.f.id))}>
        <IconButton label={allPinned ? 'Unpin' : 'Pin to top'} onPress={() => void bulkPin()}>
          {allPinned ? <PinOff size={20} color={c.fg} /> : <Pin size={20} color={c.fg} />}
        </IconButton>
        <IconButton label="Archive" onPress={() => void bulkArchive()}>
          <Archive size={20} color={c.fg} />
        </IconButton>
        <IconButton label="Delete" onPress={() => void bulkDelete()}>
          <Trash2 size={20} color={c.debt} />
        </IconButton>
      </SelectionBar>
      <FriendFormSheet visible={adding} onClose={() => setAdding(false)} onCreated={(f) => router.push(`/friend/${f.id}`)} />
    </View>
  );
}
