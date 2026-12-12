import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { deleteGroup, restoreGroup, setGroupArchived, updateGroup } from '@/data/repos';
import { activeGroups, archivedGroups, deleteGroupBlocker, groupExpenses, groupMembers, yourGroupNet } from '@/data/select';
import { useAppData } from '@/data/useData';
import { magnitudeIn } from '@/domain/rates';
import { ArchivedSection } from '@/features/ArchivedSection';
import { NewGroupSheet } from '@/features/GroupSheets';
import { ListControls } from '@/features/ListControls';
import { BalanceRow } from '@/features/rows';
import { humaneDate } from '@/shared/lib/dates';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Empty } from '@/ui/Empty';
import { Archive, Pin, PinOff, Plus, Trash2, UsersRound } from '@/ui/Icon';
import { IconButton, Screen } from '@/ui/Screen';
import { ListSkeleton } from '@/ui/Skeleton';
import { SelectionBar, useMultiSelect } from '@/ui/SelectionBar';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

function GroupIcon({ emoji }: { emoji?: string | null | undefined }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      {emoji ? <Text variant="heading">{emoji}</Text> : <UsersRound size={22} color={c.primary} />}
    </View>
  );
}

export default function Groups() {
  const data = useAppData();
  const { c } = useTheme();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const rates = useSettings((s) => s.rates);
  const sort = useSettings((s) => s.groupsSort);
  const filter = useSettings((s) => s.groupsFilter);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const sel = useMultiSelect();

  if (!data)
    return (
      <Screen title="Groups">
        <ListSkeleton />
      </Screen>
    );
  const all = activeGroups(data);
  const archived = archivedGroups(data);
  const query = q.trim().toLowerCase();
  const rows = all
    .map((g) => {
      const net = yourGroupNet(data, g.id);
      const expenses = groupExpenses(data, g.id);
      const last = expenses.reduce<string | null>((m, e) => (!m || e.occurredOn > m ? e.occurredOn : m), null);
      return { g, net, count: expenses.length, people: groupMembers(data, g.id).length, last, mag: magnitudeIn(net, defaultCurrency, rates) };
    })
    .filter(({ g }) => !query || g.name.toLowerCase().includes(query))
    .filter(({ net }) => (filter === 'owesMe' ? Object.values(net).some((v) => v > 0) : filter === 'iOwe' ? Object.values(net).some((v) => v < 0) : true))
    .sort((a, b) => {
      if (a.g.pinned !== b.g.pinned) return a.g.pinned ? -1 : 1;
      if (sort === 'name') return a.g.name.localeCompare(b.g.name);
      if (sort === 'balance') return b.mag - a.mag;
      return (b.last ?? b.g.createdAt).localeCompare(a.last ?? a.g.createdAt);
    });
  const selected = all.filter((g) => sel.has(g.id));
  const allPinned = selected.length > 0 && selected.every((g) => g.pinned);

  const bulkPin = async () => {
    for (const g of selected) await updateGroup(g.id, { pinned: !allPinned });
    toast(allPinned ? 'Unpinned' : 'Pinned to the top');
    sel.clear();
  };
  const bulkArchive = async () => {
    let done = 0;
    let reason = '';
    for (const g of selected) {
      const res = await setGroupArchived(g.id, true);
      if (res.ok) done++;
      else reason ||= res.reason;
    }
    const skipped = selected.length - done;
    toast(done === 0 ? reason || 'Nothing could be archived.' : skipped ? `Archived ${done}. ${skipped} couldn’t be archived yet.` : `Archived ${done}`);
    sel.clear();
  };
  const bulkDelete = async () => {
    const ok = selected.filter((g) => !deleteGroupBlocker(data, g.id));
    if (ok.length === 0) {
      toast(deleteGroupBlocker(data, selected[0]?.id ?? '') ?? 'Nothing could be deleted.');
      return sel.clear();
    }
    const n = ok.length;
    if (!(await confirm({ title: `Delete ${n} ${n === 1 ? 'group' : 'groups'}?`, message: 'Their expenses go too. You can undo right after, or restore them from Trash.', confirmLabel: 'Delete', destructive: true }))) return;
    for (const g of ok) await deleteGroup(g.id);
    sel.clear();
    const skipped = selected.length - n;
    toast(skipped ? `Deleted ${n}. ${skipped} couldn’t be deleted.` : `Deleted ${n}`, {
      label: 'Undo',
      run: () =>
        void (async () => {
          for (const g of ok) await restoreGroup(g.id);
        })(),
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title="Groups"
        right={
          <IconButton label="New group" onPress={() => setCreating(true)}>
            <Plus size={20} color={c.fg} />
          </IconButton>
        }
      >
        {all.length === 0 && archived.length === 0 ? (
          <Empty icon={<UsersRound size={30} color={c.primary} />} title="No groups yet" body="Trips, flatshares and dinners: split them in a group." action={<Button label="New group" onPress={() => setCreating(true)} />} />
        ) : null}
        {all.length > 0 ? (
          <>
            <ListControls query={q} onQuery={setQ} placeholder="Search groups" filter={filter} onFilter={(groupsFilter) => useSettings.getState().set({ groupsFilter })} sort={sort} onSort={(groupsSort) => useSettings.getState().set({ groupsSort })} />
            {rows.map(({ g, net, count, people, last }, i) => (
              <BalanceRow
                key={g.id}
                index={i}
                name={g.name}
                color={g.color}
                subtitle={`${people} people · ${count === 0 ? 'No expenses yet' : `${count} ${count === 1 ? 'expense' : 'expenses'}${last ? ` · ${humaneDate(last)}` : ''}`}`}
                leading={<GroupIcon emoji={g.emoji} />}
                net={net}
                pinned={g.pinned}
                selecting={sel.active}
                selected={sel.has(g.id)}
                onPress={() => (sel.active ? sel.toggle(g.id) : router.push(`/group/${g.id}`))}
                onLongPress={() => (sel.active ? sel.toggle(g.id) : sel.start(g.id))}
              />
            ))}
            {rows.length === 0 ? (
              <View style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
                <Text tone="muted">No groups match.</Text>
                {filter !== 'all' ? <Button label="Show all groups" kind="tonal" size="sm" onPress={() => useSettings.getState().set({ groupsFilter: 'all' })} /> : null}
              </View>
            ) : (
              <Text variant="caption" tone="muted" center>
                Press and hold a group to select several.
              </Text>
            )}
          </>
        ) : null}
        <ArchivedSection count={archived.length}>
          {archived.map((g, i) => (
            <BalanceRow key={g.id} index={i} name={g.name} color={g.color} leading={<GroupIcon emoji={g.emoji} />} net={{}} subtitle="Archived · hold to unarchive" onPress={() => router.push(`/group/${g.id}`)} onLongPress={() => void setGroupArchived(g.id, false).then(() => toast(`${g.name} unarchived`))} />
          ))}
        </ArchivedSection>
      </Screen>
      <SelectionBar sel={sel} total={rows.length} onSelectAll={() => sel.setAll(rows.map((r) => r.g.id))}>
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
      <NewGroupSheet visible={creating} onClose={() => setCreating(false)} onCreated={(g) => router.push(`/group/${g.id}`)} />
    </View>
  );
}
