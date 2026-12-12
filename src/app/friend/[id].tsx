import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { db } from '@/data/db';
import { deleteFriend, deleteTransaction, restoreTransaction, setFriendArchived } from '@/data/repos';
import { archiveFriendBlocker, combinedNetFor, deleteFriendBlocker, directNetFor, friendGroupDerived, friendTxns, type FriendGroupDerived } from '@/data/select';
import { useAppData, useLiveQuery, type AppData } from '@/data/useData';
import type { CurrencyMap } from '@/domain/balance';
import type { FriendTransaction } from '@/domain/types';
import { FriendSharingCard } from '@/features/cloud/SharingCard';
import { MergeFriendSheet, FriendFormSheet, ReminderSheet } from '@/features/friend/FriendSheets2';
import { TransactionEditor } from '@/features/friend/TransactionEditor';
import { SettleSheet } from '@/features/FriendSheets';
import { attachmentOwnerSet } from '@/features/group/ExpenseFilters';
import { TypeToConfirm } from '@/features/group/GroupSettingsTab';
import { enter, layout } from '@/features/rows';
import { printFriendStatement } from '@/platform/statement';
import { getCategory } from '@/shared/lib/categories';
import { dayLabel, humaneDate } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { ActionSheet } from '@/ui/ActionSheet';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Confetti } from '@/ui/Confetti';
import { Empty } from '@/ui/Empty';
import { Archive, ArchiveRestore, ArrowLeftRight, Bell, ChevronDown, ChevronRight, FileText, GitMerge, HandCoins, Layers, ListOrdered, MoreVertical, Paperclip, Pencil, Trash2 } from '@/ui/Icon';
import { CategoryIcon } from '@/ui/Icon';
import { Amount, BalanceLines } from '@/ui/Money';
import { motion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { IconButton, Screen, SectionLabel } from '@/ui/Screen';
import { SwipeRow } from '@/ui/SwipeRow';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

/** From your side: positive means the friend owes you more after this. */
function sign(t: FriendTransaction): number {
  if (t.type === 'give') return 1;
  if (t.type === 'receive') return -1;
  return t.settlementPayer === 'friend' ? -1 : 1;
}

function kindLabel(t: FriendTransaction, name: string): string {
  if (t.type === 'give') return 'You paid';
  if (t.type === 'receive') return `${name} paid`;
  return t.settlementPayer === 'friend' ? `${name} paid you back` : `You paid ${name} back`;
}

const PAGE = 60;

export default function FriendScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAppData();
  const { c, reduceMotion } = useTheme();
  const [editor, setEditor] = useState<{ editing?: FriendTransaction } | null>(null);
  const [sheet, setSheet] = useState<null | 'settle' | 'remind' | 'merge' | 'edit' | 'menu' | 'delete'>(null);
  const [running, setRunning] = useState(false);
  const [shownCount, setShownCount] = useState(PAGE);
  const [party, setParty] = useState(0);
  const owners = useLiveQuery(() => db.attachments.where('ownerType').equals('friendTxn').toArray(), []);
  const withReceipt = useMemo(() => attachmentOwnerSet(owners), [owners]);
  const friend = data?.friends.find((f) => f.id === id && !f.deletedAt);

  if (!data) return null;
  if (!friend) {
    return (
      <Screen title="Not found" back tabPadding={false}>
        <Text tone="muted">This friend was removed.</Text>
      </Screen>
    );
  }

  const combined = combinedNetFor(data, friend.id);
  const direct = directNetFor(data, friend.id);
  const groups = friendGroupDerived(data, friend.id);
  const txns = friendTxns(data, friend.id);
  const settled = Object.values(combined).every((v) => v === 0);
  const owesYou = Object.values(combined).some((v) => v > 0);
  const groupsMap: CurrencyMap = {};
  for (const g of groups) for (const [cur, v] of Object.entries(g.net)) groupsMap[cur] = (groupsMap[cur] ?? 0) + v;
  const archiveBlocker = archiveFriendBlocker(data, friend.id);
  const deleteBlocker = deleteFriendBlocker(data, friend.id);

  // Running balance after each line, per currency (txns arrive newest first).
  const runningById = new Map<string, number>();
  if (running) {
    const per: Record<string, number> = {};
    for (let i = txns.length - 1; i >= 0; i--) {
      const t = txns[i]!;
      per[t.currency] = (per[t.currency] ?? 0) + sign(t) * t.amountMinor;
      runningById.set(t.id, per[t.currency]!);
    }
  }
  const visible = txns.slice(0, shownCount);
  const days: { day: string; items: FriendTransaction[] }[] = [];
  for (const t of visible) {
    const d = dayLabel(t.occurredOn);
    const last = days[days.length - 1];
    if (last && last.day === d) last.items.push(t);
    else days.push({ day: d, items: [t] });
  }

  const remove = (t: FriendTransaction) => {
    void deleteTransaction(t.id);
    toast('Transaction deleted', { label: 'Undo', run: () => void restoreTransaction(t.id) });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title={friend.name}
        subtitle={friend.archived ? 'Archived' : undefined}
        back
        tabPadding={false}
        right={
          <IconButton label="More" onPress={() => setSheet('menu')}>
            <MoreVertical size={20} color={c.fg} />
          </IconButton>
        }
      >
        <Animated.View
          entering={motion(ZoomIn.springify().damping(14), reduceMotion)}
          accessible
          accessibilityLabel={settled ? `You and ${friend.name} are settled up` : owesYou ? `${friend.name} owes you` : `You owe ${friend.name}`}
          style={{ backgroundColor: settled ? c.surface : owesYou ? c.creditSoft : c.debtSoft, borderRadius: radius.xl, padding: space.lg, gap: space.md }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Avatar name={friend.name} color={friend.avatarColor} size={56} />
            <View style={{ flex: 1 }}>
              <Text tone="muted">{settled ? 'All settled up' : owesYou ? `${friend.name} owes you` : `You owe ${friend.name}`}</Text>
              <BalanceLines map={combined} variant="title" align="left" emptyLabel="" />
            </View>
          </View>
          {groups.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Pill label="Direct" map={direct} />
              <Pill label="Groups" map={groupsMap} icon={<Layers size={12} color={c.mutedFg} />} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Settle up" kind="tonal" disabled={Object.keys(direct).length === 0} icon={<HandCoins size={18} color={c.primary} />} onPress={() => setSheet('settle')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Add" icon={<ArrowLeftRight size={18} color={c.primaryFg} />} onPress={() => setEditor({})} accessibilityHint="Adds a transaction with this friend" />
            </View>
          </View>
          {owesYou ? <Button label={`Remind ${friend.name}`} kind="ghost" icon={<Bell size={18} color={c.primary} />} onPress={() => setSheet('remind')} /> : null}
        </Animated.View>

        <FriendSharingCard friend={friend} />

        {groups.length ? <SectionLabel>From groups</SectionLabel> : null}
        {groups.map((g) => (
          <GroupCard key={g.group.id} derived={g} data={data} />
        ))}

        <SectionLabel
          right={
            txns.length ? (
              <PressableScale
                onPress={() => setRunning((v) => !v)}
                accessibilityRole="switch"
                accessibilityState={{ checked: running }}
                accessibilityLabel="Running balance"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 32, borderRadius: radius.pill, borderWidth: 1, borderColor: running ? c.primary : c.border, backgroundColor: running ? c.primarySoft : 'transparent' }}
              >
                <ListOrdered size={14} color={running ? c.primary : c.mutedFg} />
                <Text variant="caption" style={{ color: running ? c.primary : c.mutedFg }}>
                  Running balance
                </Text>
              </PressableScale>
            ) : undefined
          }
        >{`Direct with ${friend.name}`}</SectionLabel>
        {txns.length === 0 ? (
          <Empty icon={<ArrowLeftRight size={30} color={c.primary} />} title={`Nothing yet with ${friend.name}`} body="Record money you lend, borrow or split directly." />
        ) : (
          days.map((grp) => (
            <View key={grp.day} style={{ gap: space.sm }}>
              <Text variant="label" tone="muted" style={{ marginTop: space.xs }}>
                {grp.day}
              </Text>
              {grp.items.map((t, i) => (
                <Animated.View key={t.id} entering={enter(i, reduceMotion)} layout={layout}>
                  <SwipeRow onDelete={() => remove(t)} onEdit={() => setEditor({ editing: t })}>
                    <PressableScale
                      onPress={() => setEditor({ editing: t })}
                      accessibilityLabel={`${t.note || kindLabel(t, friend.name)}, ${humaneDate(t.occurredOn)}. Tap to edit.`}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}
                    >
                      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.type === 'settlement' ? c.primarySoft : sign(t) > 0 ? c.creditSoft : c.debtSoft }}>
                        {t.type === 'settlement' ? (
                          <HandCoins size={18} color={c.primary} />
                        ) : t.category ? (
                          <CategoryIcon category={t.category} size={18} color={sign(t) > 0 ? c.credit : c.debt} />
                        ) : (
                          <ArrowLeftRight size={18} color={sign(t) > 0 ? c.credit : c.debt} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                            {t.note || kindLabel(t, friend.name)}
                          </Text>
                          {withReceipt.has(t.id) ? <Paperclip size={13} color={c.mutedFg} /> : null}
                        </View>
                        <Text variant="caption" tone="muted" numberOfLines={1}>
                          {t.note ? kindLabel(t, friend.name) : t.category ? getCategory(t.category).label : humaneDate(t.occurredOn)}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Amount minor={sign(t) * t.amountMinor} currency={t.currency} signed showPlus />
                        {running ? (
                          <Text variant="caption" tone="muted">
                            bal <Amount minor={runningById.get(t.id) ?? 0} currency={t.currency} signed variant="caption" />
                          </Text>
                        ) : null}
                      </View>
                    </PressableScale>
                  </SwipeRow>
                </Animated.View>
              ))}
            </View>
          ))
        )}
        {shownCount < txns.length ? <Button label={`Show more (${txns.length - shownCount} older)`} kind="ghost" onPress={() => setShownCount((n) => n + PAGE)} /> : null}
        {txns.length ? (
          <Text variant="caption" tone="muted" center>
            Swipe right to edit, left to delete.
          </Text>
        ) : null}
      </Screen>

      <TransactionEditor visible={editor !== null} onClose={() => setEditor(null)} friend={friend} editing={editor?.editing} />
      <SettleSheet
        visible={sheet === 'settle'}
        onClose={() => setSheet(null)}
        friend={friend}
        directNet={direct}
        onSettled={() => {
          setParty((n) => n + 1);
          toast(`Settled up with ${friend.name}`);
        }}
      />
      <ReminderSheet visible={sheet === 'remind'} onClose={() => setSheet(null)} friend={friend} net={combined} />
      <MergeFriendSheet visible={sheet === 'merge'} onClose={() => setSheet(null)} friend={friend} data={data} />
      <FriendFormSheet visible={sheet === 'edit'} onClose={() => setSheet(null)} editing={friend} />
      <ActionSheet
        visible={sheet === 'menu'}
        onClose={() => setSheet(null)}
        title={friend.name}
        actions={[
          { label: 'Edit friend', icon: (col) => <Pencil size={20} color={col} />, onPress: () => setSheet('edit') },
          {
            label: 'Export a PDF statement',
            icon: (col) => <FileText size={20} color={col} />,
            onPress: () => {
              setSheet(null);
              void printFriendStatement(friend, txns).then((ok) => !ok && toast('Couldn’t make the statement. Try again.'));
            },
          },
          friend.archived
            ? {
                label: 'Unarchive',
                icon: (col) => <ArchiveRestore size={20} color={col} />,
                onPress: () => {
                  setSheet(null);
                  void setFriendArchived(friend.id, false).then(() => toast('Unarchived'));
                },
              }
            : {
                label: 'Archive',
                hint: archiveBlocker ?? 'Hides them from your lists. Their history stays.',
                disabled: archiveBlocker !== null,
                icon: (col) => <Archive size={20} color={col} />,
                onPress: () => {
                  setSheet(null);
                  void setFriendArchived(friend.id, true).then((res) => {
                    if (!res.ok) return toast(res.reason);
                    toast('Archived');
                    router.back();
                  });
                },
              },
          { label: 'Merge a duplicate', icon: (col) => <GitMerge size={20} color={col} />, onPress: () => setSheet('merge') },
          { label: 'Delete friend', hint: deleteBlocker ?? undefined, disabled: deleteBlocker !== null, danger: true, icon: (col) => <Trash2 size={20} color={col} />, onPress: () => setSheet('delete') },
        ]}
      />
      <TypeToConfirm
        visible={sheet === 'delete'}
        onClose={() => setSheet(null)}
        title={`Delete ${friend.name}?`}
        message={`This deletes ${friend.name} and all your direct transactions with them. You can restore them from Trash.`}
        word={friend.name}
        confirmLabel="Delete"
        onConfirm={async () => {
          const res = await deleteFriend(friend.id);
          if (!res.ok) return toast(res.reason);
          setSheet(null);
          toast(`Deleted ${friend.name}`);
          router.back();
        }}
      />
      <Confetti run={party} />
    </View>
  );
}

function Pill({ label, map, icon }: { label: string; map: CurrencyMap; icon?: ReactNode }) {
  const { c } = useTheme();
  const entries = Object.entries(map).filter(([, v]) => v !== 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, backgroundColor: c.surface, paddingHorizontal: 10, paddingVertical: 4 }}>
      {icon}
      <Text variant="caption" style={{ fontWeight: '600' }}>
        {label}
      </Text>
      {entries.length === 0 ? (
        <Text variant="caption" tone="muted">
          settled
        </Text>
      ) : (
        entries.map(([cur, v]) => <Amount key={cur} minor={v} currency={cur} signed showPlus variant="caption" />)
      )}
    </View>
  );
}

function GroupCard({ derived, data }: { derived: FriendGroupDerived; data: AppData }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const { group, net, gross, lines } = derived;
  const grossDiffers = JSON.stringify(net) !== JSON.stringify(gross);
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
      <PressableScale
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${group.name}, from group. ${open ? 'Hide' : 'Show'} expenses.`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md }}
      >
        <Avatar name={group.name} color={group.color} size={40} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {group.emoji ? `${group.emoji} ` : ''}
            {group.name}
          </Text>
          <Text variant="caption" tone="muted">
            from group
          </Text>
        </View>
        <BalanceLines map={net} />
        {open ? <ChevronDown size={18} color={c.mutedFg} /> : <ChevronRight size={18} color={c.mutedFg} />}
      </PressableScale>
      {open ? (
        <View style={{ borderTopWidth: 1, borderTopColor: c.border }}>
          {lines.map((line) => {
            const exp = data.expenses.find((e) => e.id === line.expenseId);
            if (!exp) return null;
            return (
              <PressableScale key={line.expenseId} onPress={() => router.push(`/expense/${exp.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: 10 }}>
                <CategoryIcon category={exp.category} size={16} color={c.mutedFg} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1}>{exp.title || getCategory(exp.category).label}</Text>
                  <Text variant="caption" tone="muted">
                    {humaneDate(exp.occurredOn)}
                  </Text>
                </View>
                <Amount minor={line.delta} currency={line.currency} signed showPlus />
              </PressableScale>
            );
          })}
          {grossDiffers ? (
            <View style={{ paddingHorizontal: space.md, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border }}>
              <Text variant="caption" tone="muted">
                Some of this nets out with other people in the group, so the amount to settle is smaller than the total shared.
              </Text>
            </View>
          ) : null}
          <PressableScale onPress={() => router.push(`/group/${group.id}?tab=balances`)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.md, borderTopWidth: 1, borderTopColor: c.border }}>
            <Text variant="bodyStrong" tone="primary">
              Settle in group
            </Text>
            <ChevronRight size={16} color={c.primary} />
          </PressableScale>
        </View>
      ) : null}
    </View>
  );
}
