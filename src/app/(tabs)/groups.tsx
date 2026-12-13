import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Archive, ArrowDownUp, Boxes, Check, Pin, PinOff, Plus, Receipt, Trash2 } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { Chip, EmptyState } from '@/ui/Controls';
import { Button, IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { Avatar, AvatarStack } from '@/ui/Avatar';
import { BalanceLines, NetTotal, balanceSentence } from '@/ui/Money';
import { MenuSheet } from '@/ui/MenuSheet';
import { SwipeRow } from '@/ui/SwipeRow';
import { SelectionBar } from '@/ui/SelectionBar';
import { useBackWhile } from '@/ui/useBackWhile';
import { Collapsible } from '@/ui/Collapsible';
import { ConfirmDialog } from '@/ui/Dialog';
import { useToast } from '@/ui/Toast';
import { Pressable } from '@/ui/Pressable';
import { ListRow } from '@/ui/ListRow';
import { CardRow } from '@/ui/CardRow';
import { Icon } from '@/ui/Icon';
import { useAppData } from '@/data/useData';
import { activeGroups, allGroupsNet, archivedGroups, groupExpenses, groupMembers, yourGroupNet } from '@/data/select';
import { deleteGroup, restoreGroup, setGroupArchived, updateGroup } from '@/data/repos';
import { magnitudeIn } from '@/domain/rates';
import { humaneDate } from '@/lib/dates';
import { useListPref, useSettings } from '@/features/settings/store';
import { useQuickAdd } from '@/features/quickadd/store';

type Sort = 'recent' | 'name' | 'balance';
type Filter = 'all' | 'owesMe' | 'iOwe';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'recent', label: 'Recent' },
  { value: 'name', label: 'A–Z' },
  { value: 'balance', label: 'Balance' },
];

export default function Groups() {
  const data = useAppData();
  const toast = useToast();
  const quickAdd = useQuickAdd((s) => s.open);
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const rates = useSettings((s) => s.rates);
  const convert = useSettings((s) => s.convertTotals);
  const [sort, setSort] = useListPref<Sort>('groups.sort', 'recent');
  const [filter, setFilter] = useListPref<Filter>('groups.filter', 'all');
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const endSelection = useCallback(() => setSelected(null), []);
  useBackWhile(!!selected, endSelection);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const sortSheet = useRef<BottomSheetModal>(null);

  const active = activeGroups(data);
  const archived = archivedGroups(data);

  const rows = useMemo(() => {
    const list = activeGroups(data).map((g) => {
      const exps = groupExpenses(data, g.id);
      const net = yourGroupNet(data, g.id);
      return {
        group: g,
        members: groupMembers(data, g.id),
        net,
        count: exps.length,
        last: exps[0]?.occurredOn,
        mag: magnitudeIn(net, defaultCurrency, rates),
      };
    });
    return list
      .filter((r) => (filter === 'owesMe' ? Object.values(r.net).some((v) => v > 0) : filter === 'iOwe' ? Object.values(r.net).some((v) => v < 0) : true))
      .sort((a, b) => {
        if (a.group.pinned !== b.group.pinned) return a.group.pinned ? -1 : 1;
        if (sort === 'name') return a.group.name.localeCompare(b.group.name);
        if (sort === 'balance') return b.mag - a.mag;
        return (b.last ?? '').localeCompare(a.last ?? '') || b.group.updatedAt - a.group.updatedAt;
      });
  }, [data, filter, sort, defaultCurrency, rates]);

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
      const res = await setGroupArchived(id, true);
      if (res.ok) done++;
      else reason ||= res.reason;
    }
    setSelected(null);
    if (done === 0) toast(reason || 'Nothing could be archived.');
    else toast(done < ids.length ? `Archived ${done} · ${ids.length - done} still need settling` : `Archived ${done}`);
  };

  const bulkDelete = async () => {
    setConfirmDelete(false);
    const ids = [...(selected ?? [])];
    for (const id of ids) await deleteGroup(id);
    setSelected(null);
    toast(`Deleted ${ids.length} ${ids.length === 1 ? 'group' : 'groups'}`, {
      undo: () => {
        void (async () => {
          let blocked = 0;
          for (const id of ids) if (!(await restoreGroup(id)).ok) blocked++;
          if (blocked) toast(`${blocked} couldn't be restored. The name is in use again.`);
        })();
      },
    });
  };

  const count = selected?.size ?? 0;
  const filtered = filter !== 'all';

  return (
    <View className="flex-1 bg-bg">
      {selected ? (
        <SelectionBar
          count={count}
          onCancel={() => setSelected(null)}
          actions={
            <>
              <IconButton icon={Archive} label="Archive selected" onPress={() => void bulkArchive()} testID="groups-archive" />
              <IconButton icon={Trash2} label="Delete selected" tone="debt" onPress={() => setConfirmDelete(true)} testID="groups-delete" />
            </>
          }
        />
      ) : (
        <TopBar
          large
          title="Groups"
          actions={active.length > 0 ? <IconButton icon={Plus} label="New group" onPress={() => quickAdd({ type: 'newGroup' })} testID="groups-new" /> : null}
        />
      )}
      <Screen>
        {active.length === 0 && archived.length === 0 ? (
          <EmptyState icon={Boxes} title="Create a group" body="For a trip, a flat or an event. Split expenses and settle up with everyone.">
            <Button label="Create a group" icon={Plus} onPress={() => quickAdd({ type: 'newGroup' })} testID="groups-empty-new" />
          </EmptyState>
        ) : null}

        {active.length > 0 ? (
          <>
            <View className="mb-4 flex-row items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary-soft/25 px-4 py-3.5" accessibilityLabel="Balance summary">
              <Text variant="label" weight="semibold" tone="primary" className="shrink">
                Your net across all groups
              </Text>
              <View className="min-w-0 flex-1">
                <NetTotal map={allGroupsNet(data)} defaultCurrency={defaultCurrency} rates={rates} convert={convert} emptyLabel="Settled" />
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 pb-1" className="-mx-4 mb-2 px-4">
              <Chip label="All" icon={filter === 'all' ? Check : undefined} selected={filter === 'all'} onPress={() => setFilter('all')} />
              <Chip label="You're owed" icon={filter === 'owesMe' ? Check : undefined} selected={filter === 'owesMe'} onPress={() => setFilter('owesMe')} />
              <Chip label="You owe" icon={filter === 'iOwe' ? Check : undefined} selected={filter === 'iOwe'} onPress={() => setFilter('iOwe')} />
              <View className="w-2" />
              <Chip label={SORTS.find((s) => s.value === sort)!.label} icon={ArrowDownUp} onPress={() => sortSheet.current?.present()} />
            </ScrollView>

            <View className="mb-2 min-h-10 flex-row items-center justify-between">
              <Text variant="label" tone="muted" weight="normal">
                {rows.length} {rows.length === 1 ? 'group' : 'groups'}
              </Text>
              <Pressable onPress={() => setSelected((s) => (s ? null : new Set()))} hitSlop={10} accessibilityRole="button" testID="groups-select">
                <Text variant="label" weight="semibold" tone="primary">
                  {selected ? 'Done' : 'Select'}
                </Text>
              </Pressable>
            </View>

            <View className="gap-2">
              {rows.map(({ group, members, net, count: n, last }) => (
                <SwipeRow
                  key={group.id}
                  {...(selected ? {} : { swipeRight: { icon: Receipt, label: 'Expense', tone: 'primary' as const, onAction: () => quickAdd({ type: 'expense', groupId: group.id }) } })}
                >
                  <CardRow
                    leading={<Avatar name={group.name} emoji={group.emoji} color={group.color} size={44} />}
                    title={group.name}
                    titleIcons={group.pinned ? { before: <Icon icon={Pin} size={13} tone="primary" /> } : {}}
                    subtitle={
                      <View className="mt-0.5 flex-row flex-wrap items-center gap-x-2 gap-y-1">
                        <Text variant="caption" tone="muted">
                          {n} {n === 1 ? 'expense' : 'expenses'}
                          {last ? ` · ${humaneDate(last)}` : ''}
                        </Text>
                        <AvatarStack names={members.map((m) => m.displayName)} size={20} />
                      </View>
                    }
                    trailing={selected ? null : <BalanceLines map={net} emptyLabel="Settled" />}
                    selecting={!!selected}
                    selected={!!selected?.has(group.id)}
                    onPress={() => (selected ? toggle(group.id) : router.push(`/group/${group.id}`))}
                    onLongPress={() => (selected ? toggle(group.id) : setSelected(new Set([group.id])))}
                    accessibilityLabel={`${group.name}. ${balanceSentence(net, 'You')}`}
                    testID={`group-row-${group.name}`}
                    actions={
                      selected ? null : (
                        <IconButton
                          icon={group.pinned ? PinOff : Pin}
                          label={group.pinned ? `Unpin ${group.name}` : `Pin ${group.name} to the top`}
                          size={36}
                          tone="muted-fg"
                          onPress={() => void updateGroup(group.id, { pinned: !group.pinned })}
                        />
                      )
                    }
                  />
                </SwipeRow>
              ))}
              {rows.length === 0 ? (
                <View className="items-center gap-3 py-10">
                  <Text tone="muted" className="text-center">
                    {filtered ? `No groups match “${filter === 'owesMe' ? "You're owed" : 'You owe'}”.` : 'No groups to show.'}
                  </Text>
                  {filtered ? <Button label="Show all groups" variant="secondary" size="sm" onPress={() => setFilter('all')} /> : null}
                </View>
              ) : null}
            </View>
          </>
        ) : null}

        <Collapsible title="Archived" count={archived.length} testID="groups-archived">
          {archived.map((g) => (
            <View key={g.id} className="overflow-hidden rounded-lg border border-border/60 bg-surface">
              <ListRow
                title={g.name}
                subtitle="Archived"
                leading={<Avatar name={g.name} emoji={g.emoji} color={g.color} />}
                onPress={() => router.push(`/group/${g.id}`)}
                trailing={<Button label="Unarchive" variant="ghost" size="sm" onPress={() => void setGroupArchived(g.id, false)} />}
              />
            </View>
          ))}
        </Collapsible>
      </Screen>

      <MenuSheet
        ref={sortSheet}
        title="Sort groups by"
        items={SORTS.map((s) => ({ key: `sort-${s.value}`, label: s.label, selected: s.value === sort, onPress: () => setSort(s.value) }))}
      />
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${count} ${count === 1 ? 'group' : 'groups'}?`}
        body="This moves the selected groups and their expenses to Trash. You can undo right after, or restore them from Trash."
        confirmLabel="Delete"
        danger
        onConfirm={() => void bulkDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}
