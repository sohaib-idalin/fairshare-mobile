import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import {
  Archive, ArrowLeftRight, ArrowUpRight, Bell, ChevronDown, ChevronRight, FileText, GitMerge, HandCoins, Layers, ListOrdered, MoreVertical, Paperclip, Pencil, Pin, PinOff, Trash2,
} from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { Avatar } from '@/ui/Avatar';
import { Button, IconButton } from '@/ui/Button';
import { Chip, EmptyState } from '@/ui/Controls';
import { Icon } from '@/ui/Icon';
import { Money, BalanceLines, balanceSentence, compactSigned } from '@/ui/Money';
import { MenuSheet } from '@/ui/MenuSheet';
import { FriendSharingCard } from '@/features/cloud/SharingCard';
import { SwipeRow } from '@/ui/SwipeRow';
import { Pressable } from '@/ui/Pressable';
import { ConfirmDialog } from '@/ui/Dialog';
import { useToast } from '@/ui/Toast';
import { categoryIcon } from '@/ui/categoryIcons';
import { cn } from '@/ui/cn';
import { useAppData, useLiveRead, type AppData } from '@/data/useData';
import { db } from '@/data/db';
import { archiveFriendBlocker, combinedNetFor, deleteFriendBlocker, directNetFor, friendGroupDerived, friendTxns, type FriendGroupDerived } from '@/data/select';
import { deleteFriend, deleteTransaction, restoreTransaction, setFriendArchived, updateFriend } from '@/data/repos';
import { getCategory } from '@/domain/categories';
import { friendTxnSign, type CurrencyMap } from '@/domain/balance';
import { friendNetHistory } from '@/domain/history';
import { Sparkline } from '@/ui/Sparkline';
import { ValueSwap } from '@/ui/ValueSwap';
import { dayLabel, humaneDate } from '@/lib/dates';
import { friendStatementHtml } from '@/lib/statement';
import { previewStatement } from '@/lib/statementPreview';
import { useSettings } from '@/features/settings/store';
import { FriendForm } from '@/features/friends/FriendForm';
import { TransactionForm } from '@/features/friends/TransactionForm';
import { SettleForm } from '@/features/friends/SettleForm';
import { ReminderForm } from '@/features/friends/ReminderForm';
import { MergeForm } from '@/features/friends/MergeForm';
import type { FriendTransaction } from '@/domain/types';

type Open = null | { kind: 'txn'; editing?: FriendTransaction } | { kind: 'settle' } | { kind: 'remind' } | { kind: 'merge' } | { kind: 'edit' };

const txnLabel = (t: FriendTransaction) => (t.type === 'give' ? 'You paid' : t.type === 'receive' ? 'You received' : t.settlementPayer === 'friend' ? 'They paid you' : 'You paid them');

export default function FriendDetail() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const data = useAppData();
  const toast = useToast();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const rates = useSettings((s) => s.rates);
  const [open, setOpen] = useState<Open>(null);
  const [running, setRunning] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menu = useRef<BottomSheetModal>(null);
  const settleIn = useRef<BottomSheetModal>(null);

  const friend = data.friends.find((f) => f.id === id && !f.deletedAt);
  const { combined, direct, groups, txns } = useMemo(
    () =>
      friend
        ? { combined: combinedNetFor(data, friend.id), direct: directNetFor(data, friend.id), groups: friendGroupDerived(data, friend.id), txns: friendTxns(data, friend.id) }
        : { combined: {}, direct: {}, groups: [] as FriendGroupDerived[], txns: [] as FriendTransaction[] },
    [data, friend],
  );
  const withReceipts = useLiveRead(() => new Set(db.attachments.where('ownerType').equals('friendTxn').allSync().map((a) => a.ownerId)), ['attachments'], 'friendTxn');

  if (!friend) {
    return (
      <View className="flex-1 bg-bg">
        <TopBar back title="Not found" />
        <Text tone="muted" className="px-5 pt-4">
          This friend no longer exists.
        </Text>
      </View>
    );
  }

  const groupsMap: CurrencyMap = {};
  for (const g of groups) for (const [c, v] of Object.entries(g.net)) groupsMap[c] = (groupsMap[c] ?? 0) + v;
  const hasDirect = Object.values(direct).some((v) => v !== 0);
  // Group debts are settled inside their group, so Settle up takes you there.
  const groupsOwing = groups.filter((g) => Object.values(g.net).some((v) => v !== 0));
  const canSettle = hasDirect || groupsOwing.length > 0;
  const openGroupBalances = (groupId: string) => router.push(`/group/${groupId}?tab=balances`);
  const settle = () => {
    if (hasDirect) setOpen({ kind: 'settle' });
    else if (groupsOwing.length === 1) openGroupBalances(groupsOwing[0]!.group.id);
    else settleIn.current?.present();
  };
  const archiveBlocker = archiveFriendBlocker(data, friend.id);
  const deleteBlocker = deleteFriendBlocker(data, friend.id);
  const entries = Object.entries(combined).filter(([, v]) => v !== 0);
  // The direct balance's history, in the currency with the most payments.
  const counts = new Map<string, number>();
  for (const t of txns) counts.set(t.currency, (counts.get(t.currency) ?? 0) + 1);
  const historyCur = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const history = historyCur ? friendNetHistory(txns, historyCur) : [];

  const removeTxn = async (t: FriendTransaction) => {
    await deleteTransaction(t.id);
    toast('Transaction deleted', { undo: () => void restoreTransaction(t.id) });
  };

  return (
    <View className="flex-1 bg-bg">
      <TopBar back title={friend.name} actions={<IconButton icon={MoreVertical} label="More" onPress={() => menu.current?.present()} testID="friend-more" />} />
      <Screen bottomSpace={32}>
        <View className="mb-4 rounded-xl border border-primary/15 bg-primary-soft/25 p-5" accessibilityLabel={balanceSentence(combined, friend.name)}>
          <View className="flex-row items-center gap-4">
            <Avatar name={friend.name} color={friend.avatarColor} size={56} />
            <View className="min-w-0 flex-1">
              <ValueSwap value={JSON.stringify(entries)}>
                {entries.length === 0 ? (
                  <Text variant="title-lg" tone="muted">
                    All settled up
                  </Text>
                ) : (
                  entries.map(([cur, v]) => (
                    <View key={cur} className="max-w-full flex-row items-baseline gap-2">
                      <Money minor={v} currency={cur} tone="signed" variant="headline" weight="extrabold" />
                      <Text variant="label" tone="muted">
                        {v > 0 ? 'owes you' : 'you owe'}
                      </Text>
                    </View>
                  ))
                )}
              </ValueSwap>
              {history.length >= 3 ? (
                <View className="mt-1.5 flex-row items-center gap-2" testID="friend-history">
                  <Sparkline points={history} width={88} height={22} label={`Your balance with ${friend.name} over time`} />
                  <Text variant="caption" tone="muted">
                    {groups.length > 0 ? `Direct, ${historyCur}` : 'Over time'}
                  </Text>
                </View>
              ) : null}
              {groups.length > 0 ? (
                <View className="mt-2 flex-row flex-wrap gap-1.5">
                  <View className="flex-row items-center gap-1 rounded-full bg-surface/80 px-2.5 py-1">
                    <Text variant="caption" weight="medium">Direct</Text>
                    <Text variant="caption" tone="muted">{hasDirect ? compactSigned(direct, defaultCurrency, rates) : '0'}</Text>
                  </View>
                  <View className="flex-row items-center gap-1 rounded-full bg-surface/80 px-2.5 py-1">
                    <Icon icon={Layers} size={11} tone="muted-fg" />
                    <Text variant="caption" weight="medium">Groups</Text>
                    <Text variant="caption" tone="muted">{compactSigned(groupsMap, defaultCurrency, rates)}</Text>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
          <View className="mt-4 flex-row gap-2">
            {canSettle ? <Button label="Settle up" icon={HandCoins} variant="tonal" className="flex-1" onPress={settle} testID="friend-settle" /> : null}
            <Button label="Add" icon={ArrowLeftRight} className="flex-1" onPress={() => setOpen({ kind: 'txn' })} testID="friend-add" />
          </View>
          {Object.values(combined).some((v) => v > 0) ? (
            <Button label={`Remind ${friend.name}`} icon={Bell} variant="ghost" className="mt-2" block onPress={() => setOpen({ kind: 'remind' })} testID="friend-remind" />
          ) : null}
        </View>

        {groups.length > 0 ? (
          <View className="mb-5">
            <View className="mb-2 flex-row items-center gap-1.5 px-1">
              <Icon icon={Layers} size={14} tone="fg" />
              <Text variant="title">From groups</Text>
            </View>
            <View className="gap-2">
              {groups.map((g) => (
                <GroupDerivedCard key={g.group.id} derived={g} data={data} />
              ))}
            </View>
          </View>
        ) : null}

        <View className="mb-2 flex-row items-center justify-between px-1">
          <Text variant="title" className="flex-1" numberOfLines={1}>
            Direct with {friend.name}
          </Text>
          {txns.length > 0 ? <Chip label="Running balance" icon={ListOrdered} selected={running} onPress={() => setRunning((r) => !r)} /> : null}
        </View>
        {txns.length === 0 && groups.length > 0 ? (
          <View className="mb-5 flex-row items-center gap-3 rounded-lg bg-surface px-4 py-3">
            <Text variant="label" tone="muted" className="flex-1">
              Nothing direct yet. Money you lend or borrow outside a group shows here.
            </Text>
            <Button label="Add" icon={ArrowLeftRight} size="sm" variant="tonal" onPress={() => setOpen({ kind: 'txn' })} testID="friend-add-direct" />
          </View>
        ) : txns.length === 0 ? (
          <EmptyState icon={ArrowLeftRight} title={`No transactions yet with ${friend.name}`} body="Record money you lend, borrow or split.">
            <Button label="Add transaction" icon={ArrowLeftRight} onPress={() => setOpen({ kind: 'txn' })} />
          </EmptyState>
        ) : (
          <Ledger txns={txns} running={running} withReceipts={withReceipts} onEdit={(t) => setOpen({ kind: 'txn', editing: t })} onDelete={(t) => void removeTxn(t)} />
        )}
        <FriendSharingCard friend={friend} />
      </Screen>

      <MenuSheet
        ref={menu}
        items={[
          { key: 'edit', label: 'Edit friend', icon: Pencil, onPress: () => setOpen({ kind: 'edit' }) },
          {
            key: 'pin',
            label: friend.pinned ? 'Unpin from the top' : 'Pin to the top',
            icon: friend.pinned ? PinOff : Pin,
            onPress: () => void updateFriend(friend.id, { pinned: !friend.pinned }).then(() => toast(friend.pinned ? 'Unpinned' : 'Pinned to the top')),
          },
          {
            key: 'statement',
            label: 'Statement (PDF)',
            icon: FileText,
            onPress: () => previewStatement(friendStatementHtml(friend, txns, groups.map((g) => ({ name: g.group.name, net: g.net }))), `${friend.name} statement`),
          },
          friend.archived
            ? { key: 'unarchive', label: 'Unarchive', icon: Archive, onPress: () => void setFriendArchived(friend.id, false).then(() => toast('Unarchived')) }
            : {
                key: 'archive',
                label: 'Archive',
                icon: Archive,
                disabled: archiveBlocker !== null,
                hint: archiveBlocker ?? undefined,
                onPress: () =>
                  void setFriendArchived(friend.id, true).then((r) => {
                    if (!r.ok) return toast(r.reason);
                    toast('Archived');
                    router.back();
                  }),
              },
          { key: 'merge', label: 'Merge a duplicate', icon: GitMerge, onPress: () => setOpen({ kind: 'merge' }) },
          { key: 'delete', label: 'Delete friend', icon: Trash2, tone: 'debt', disabled: deleteBlocker !== null, hint: deleteBlocker ?? undefined, onPress: () => setConfirmDelete(true) },
        ]}
      />

      <MenuSheet
        ref={settleIn}
        title={`Settle up with ${friend.name}`}
        items={groupsOwing.map((g) => ({
          key: g.group.id,
          label: `Settle in ${g.group.name}`,
          icon: HandCoins,
          onPress: () => openGroupBalances(g.group.id),
        }))}
      />
      {open?.kind === 'txn' ? <TransactionForm friend={friend} editing={open.editing} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'settle' ? <SettleForm friend={friend} directNet={direct} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'remind' ? <ReminderForm friend={friend} net={combined} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'merge' ? <MergeForm friend={friend} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'edit' ? <FriendForm editing={friend} onClose={() => setOpen(null)} /> : null}
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${friend.name}?`}
        body={`This moves ${friend.name} and their direct transactions to Trash. You can restore them from there.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteFriend(friend.id).then((r) => {
            if (!r.ok) return toast(r.reason);
            toast(`Deleted ${friend.name}`);
            router.back();
          });
        }}
      />
    </View>
  );
}

function GroupDerivedCard({ derived, data }: { derived: FriendGroupDerived; data: AppData }) {
  const [open, setOpen] = useState(false);
  const { group, net, gross, lines } = derived;
  const grossDiffers = JSON.stringify(net) !== JSON.stringify(gross);
  return (
    <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} className="min-h-16 flex-row items-center gap-3 p-3.5">
        <Avatar name={group.name} emoji={group.emoji} color={group.color} />
        <View className="min-w-0 flex-1">
          <Text variant="title" numberOfLines={1}>{group.name}</Text>
          <Text variant="caption" tone="muted">from group</Text>
        </View>
        <BalanceLines map={net} variant="label" />
        <Icon icon={open ? ChevronDown : ChevronRight} size={18} tone="muted-fg" />
      </Pressable>
      {open ? (
        <View className="border-t border-border/60">
          {lines.map((line) => {
            const exp = data.expenses.find((e) => e.id === line.expenseId);
            if (!exp) return null;
            return (
              <Pressable key={line.expenseId} onPress={() => router.push(`/group/${group.id}?expense=${exp.id}`)} accessibilityRole="button" className="min-h-12 flex-row items-center gap-3 px-4 py-2.5">
                <Icon icon={categoryIcon(exp.category)} size={16} tone="muted-fg" />
                <View className="min-w-0 flex-1">
                  <Text variant="label" numberOfLines={1}>{exp.title || getCategory(exp.category).label}</Text>
                  <Text variant="caption" tone="muted">{humaneDate(exp.occurredOn)}</Text>
                </View>
                <Money minor={line.delta} currency={line.currency} tone="signed" showPlus variant="label" weight="semibold" />
                <Icon icon={ArrowUpRight} size={14} tone="muted-fg" />
              </Pressable>
            );
          })}
          {grossDiffers ? (
            <Text variant="caption" tone="muted" className="border-t border-border/60 px-4 py-2">
              Part of this nets out with other members, so it settles for less than you shared.
            </Text>
          ) : null}
          <Pressable onPress={() => router.push(`/group/${group.id}`)} accessibilityRole="button" className="min-h-12 flex-row items-center justify-between border-t border-border/60 px-4">
            <Text variant="label" weight="semibold" tone="primary">Settle in group</Text>
            <Icon icon={ChevronRight} size={16} tone="primary" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Ledger({
  txns,
  running,
  withReceipts,
  onEdit,
  onDelete,
}: {
  txns: FriendTransaction[];
  running: boolean;
  withReceipts: Set<string>;
  onEdit: (t: FriendTransaction) => void;
  onDelete: (t: FriendTransaction) => void;
}) {
  const compact = useSettings((s) => s.density === 'compact');
  const [limit, setLimit] = useState(60);
  const runningById = new Map<string, number>();
  if (running) {
    const per: Record<string, number> = {};
    for (let i = txns.length - 1; i >= 0; i--) {
      const t = txns[i]!;
      per[t.currency] = (per[t.currency] ?? 0) + friendTxnSign(t) * t.amountMinor;
      runningById.set(t.id, per[t.currency]!);
    }
  }
  const days: { day: string; items: FriendTransaction[] }[] = [];
  for (const t of txns.slice(0, limit)) {
    const d = dayLabel(t.occurredOn);
    const last = days[days.length - 1];
    if (last && last.day === d) last.items.push(t);
    else days.push({ day: d, items: [t] });
  }
  return (
    <View className="gap-4">
      {days.map((g) => (
        <View key={g.day}>
          <Text variant="label" weight="semibold" tone="muted" className="mb-1.5 px-1">
            {g.day}
          </Text>
          <View className="gap-2">
            {g.items.map((t) => {
              const sign = friendTxnSign(t);
              const tone = t.type === 'settlement' ? 'bg-primary-soft' : sign > 0 ? 'bg-credit/15' : 'bg-debt/15';
              return (
                <SwipeRow
                  key={t.id}
                  swipeRight={{ icon: Pencil, label: 'Edit', tone: 'primary', onAction: () => onEdit(t) }}
                  swipeLeft={{ icon: Trash2, label: 'Delete', tone: 'debt', onAction: () => onDelete(t) }}
                >
                  <Pressable onPress={() => onEdit(t)} onLongPress={() => onEdit(t)} dim={0.75} accessibilityRole="button" accessibilityHint="Swipe left to delete" testID={`txn-${t.note ?? t.id}`} className={compact ? 'min-h-12 flex-row items-center gap-3 rounded-lg border border-border/60 bg-surface px-4 py-2' : 'min-h-16 flex-row items-center gap-3 rounded-lg border border-border/60 bg-surface px-4 py-3'}>
                    <View className={cn('h-10 w-10 items-center justify-center rounded-full', tone)}>
                      <Icon icon={t.type === 'settlement' ? HandCoins : ArrowLeftRight} size={18} tone={t.type === 'settlement' ? 'primary' : sign > 0 ? 'credit' : 'debt'} />
                    </View>
                    <View className="min-w-0 flex-1">
                      <View className="flex-row items-center gap-1.5">
                        <Text variant="title" numberOfLines={1} className="shrink">{t.note || txnLabel(t)}</Text>
                        {withReceipts.has(t.id) ? <Icon icon={Paperclip} size={13} tone="muted-fg" /> : null}
                      </View>
                      {t.note ? <Text variant="label" tone="muted" weight="normal">{txnLabel(t)}</Text> : null}
                    </View>
                    <View className="max-w-[50%] items-end">
                      <Money minor={sign * t.amountMinor} currency={t.currency} tone="signed" showPlus variant="title" />
                      {running ? (
                        <View className="max-w-full flex-row items-baseline gap-1">
                          <Text variant="caption" tone="muted">bal</Text>
                          <Money minor={runningById.get(t.id) ?? 0} currency={t.currency} tone="signed" variant="caption" />
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                </SwipeRow>
              );
            })}
          </View>
        </View>
      ))}
      {txns.length > limit ? <Button label={`Show ${Math.min(60, txns.length - limit)} more`} variant="ghost" onPress={() => setLimit((l) => l + 60)} /> : null}
    </View>
  );
}
