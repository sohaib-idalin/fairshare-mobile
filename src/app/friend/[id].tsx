import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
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
import { printFriendStatement } from '@/platform/statement';
import { getCategory } from '@/shared/lib/categories';
import { dayLabel, humaneDate } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { cn } from '@/lib/cn';
import { Button as UIButton } from '@/components/ui/button';
import { IconCircle, Row } from '@/components/ui/row';
import { Text as UIText } from '@/components/ui/text';
import { ActionSheet } from '@/ui/ActionSheet';
import { Avatar } from '@/components/ui/avatar';
import { Confetti } from '@/ui/Confetti';
import { Empty } from '@/ui/Empty';
import { Archive, CategoryIcon, ArchiveRestore, ArrowLeftRight, ArrowUpRight, Bell, ChevronDown, ChevronRight, FileText, GitMerge, HandCoins, Layers, ListOrdered, MoreVertical, Paperclip, Pencil, Trash2 } from '@/ui/Icon';
import { BalanceLines, formatSigned } from '@/ui/Money';
import { IconButton, Screen } from '@/ui/Screen';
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
  const { c } = useTheme();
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
        <View
          accessible
          accessibilityLabel={settled ? `You and ${friend.name} are settled up` : owesYou ? `${friend.name} owes you` : `You owe ${friend.name}`}
          className="mb-4 rounded-xl border border-primary/15 bg-primary-soft/25 p-5"
        >
          <View className="flex-row items-center gap-4">
            <Avatar name={friend.name} color={friend.avatarColor} size={56} />
            <View className="min-w-0 flex-1">
              {settled ? (
                <UIText className="text-xl font-bold text-muted-fg">All settled up</UIText>
              ) : (
                <View className="gap-0.5">
                  {Object.entries(combined)
                    .filter(([, v]) => v !== 0)
                    .map(([cur, v]) => (
                      <View key={cur} className="flex-row items-baseline gap-2">
                        <UIText numberOfLines={1} adjustsFontSizeToFit className={cn('shrink text-2xl font-extrabold', v > 0 ? 'text-credit' : 'text-debt')}>
                          {formatSigned(v, cur)}
                        </UIText>
                        <UIText className="text-xs font-medium text-muted-fg">{v > 0 ? 'owes you' : 'you owe'}</UIText>
                      </View>
                    ))}
                </View>
              )}
              {groups.length > 0 ? (
                <View className="mt-2 flex-row flex-wrap gap-1.5">
                  <Pill label="Direct" map={direct} />
                  <Pill label="Groups" map={groupsMap} icon={<Layers size={11} color={c.mutedFg} />} />
                </View>
              ) : null}
            </View>
          </View>
          <View className="mt-4 flex-row gap-2">
            <UIButton variant="tonal" className="flex-1" disabled={Object.keys(direct).length === 0} onPress={() => setSheet('settle')}>
              <HandCoins size={16} color={c.primary} />
              <UIText>Settle up</UIText>
            </UIButton>
            <UIButton className="flex-1" onPress={() => setEditor({})} accessibilityHint="Adds a transaction with this friend">
              <ArrowLeftRight size={16} color={c.primaryFg} />
              <UIText>Add transaction</UIText>
            </UIButton>
          </View>
          {owesYou ? (
            <UIButton variant="ghost" className="mt-2" onPress={() => setSheet('remind')}>
              <Bell size={16} color={c.fg} />
              <UIText>{`Remind ${friend.name}`}</UIText>
            </UIButton>
          ) : null}
        </View>

        <FriendSharingCard friend={friend} />

        {groups.length ? (
          <View className="mb-5">
            <View className="mb-2 flex-row items-center gap-1.5 px-1">
              <Layers size={14} color={c.fg} />
              <UIText accessibilityRole="header" className="text-[15px] font-semibold">
                From groups
              </UIText>
            </View>
            <View className="gap-2">
              {groups.map((g) => (
                <GroupCard key={g.group.id} derived={g} data={data} />
              ))}
            </View>
          </View>
        ) : null}

        <View className="mb-2 flex-row items-center justify-between px-1">
          <UIText accessibilityRole="header" numberOfLines={1} className="shrink text-[15px] font-semibold">{`Direct with ${friend.name}`}</UIText>
          {txns.length ? (
            <Pressable
              onPress={() => setRunning((v) => !v)}
              accessibilityRole="switch"
              accessibilityState={{ checked: running }}
              accessibilityLabel="Running balance"
              className={cn('flex-row items-center gap-1 rounded-full border px-2.5 py-1', running ? 'border-primary bg-primary-soft' : 'border-border')}
            >
              <ListOrdered size={13} color={running ? c.primary : c.mutedFg} />
              <UIText className={cn('text-xs font-medium', running ? 'text-primary' : 'text-muted-fg')}>Running balance</UIText>
            </Pressable>
          ) : null}
        </View>
        {txns.length === 0 ? (
          <Empty
            icon={<ArrowLeftRight size={28} color={c.primary} />}
            title={`No transactions yet with ${friend.name}`}
            body="Record money you lend, borrow, or split directly."
            action={
              <UIButton onPress={() => setEditor({})}>
                <ArrowLeftRight size={16} color={c.primaryFg} />
                <UIText>Add transaction</UIText>
              </UIButton>
            }
          />
        ) : (
          <View className="gap-4">
            {days.map((grp) => (
              <View key={grp.day}>
                <UIText className="mb-1.5 px-1 text-[13px] font-semibold text-muted-fg">{grp.day}</UIText>
                <View className="gap-2">
                  {grp.items.map((t) => {
                    const s1 = sign(t);
                    return (
                      <SwipeRow key={t.id} onDelete={() => remove(t)} onEdit={() => setEditor({ editing: t })}>
                        <Row
                          onPress={() => setEditor({ editing: t })}
                          accessibilityLabel={`${t.note || kindLabel(t, friend.name)}, ${humaneDate(t.occurredOn)}. Tap to edit.`}
                          leading={
                            <IconCircle tone={t.type === 'settlement' ? 'primary' : s1 > 0 ? 'credit' : 'debt'}>
                              {t.type === 'settlement' ? (
                                <HandCoins size={18} color={c.primary} />
                              ) : t.category ? (
                                <CategoryIcon category={t.category} size={18} color={s1 > 0 ? c.credit : c.debt} />
                              ) : (
                                <ArrowLeftRight size={18} color={s1 > 0 ? c.credit : c.debt} />
                              )}
                            </IconCircle>
                          }
                          title={
                            <View className="flex-row items-center gap-1.5">
                              <UIText numberOfLines={1} className="shrink text-[15px] leading-5 font-semibold">
                                {t.note || kindLabel(t, friend.name)}
                              </UIText>
                              {withReceipt.has(t.id) ? <Paperclip size={13} color={c.mutedFg} /> : null}
                            </View>
                          }
                          subtitle={t.note ? kindLabel(t, friend.name) : t.category ? getCategory(t.category).label : undefined}
                          trailing={
                            <>
                              <UIText className={cn('text-[15px] font-bold', s1 > 0 ? 'text-credit' : 'text-debt')} style={{ fontVariant: ['tabular-nums'] }}>
                                {formatSigned(s1 * t.amountMinor, t.currency, true)}
                              </UIText>
                              {running ? (
                                <UIText className="mt-0.5 text-xs text-muted-fg">{`bal ${formatSigned(runningById.get(t.id) ?? 0, t.currency)}`}</UIText>
                              ) : null}
                            </>
                          }
                        />
                      </SwipeRow>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}
        {shownCount < txns.length ? (
          <UIButton variant="ghost" className="mt-2" onPress={() => setShownCount((n) => n + PAGE)}>
            <UIText>{`Show more (${txns.length - shownCount} older)`}</UIText>
          </UIButton>
        ) : null}
        {txns.length ? <UIText className="mt-3 text-center text-xs text-muted-fg">Swipe right to edit, left to delete.</UIText> : null}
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
  const entries = Object.entries(map).filter(([, v]) => v !== 0);
  return (
    <View className="flex-row items-center gap-1 rounded-full bg-surface/80 px-2.5 py-1">
      {icon}
      <UIText className="text-xs font-medium">{label}</UIText>
      <UIText className="text-xs text-muted-fg">
        {entries.length === 0 ? '—' : entries.map(([cur, v]) => formatSigned(v, cur, true)).join(' · ')}
      </UIText>
    </View>
  );
}

function GroupCard({ derived, data }: { derived: FriendGroupDerived; data: AppData }) {
  const { c, scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const { group, net, gross, lines } = derived;
  const grossDiffers = JSON.stringify(net) !== JSON.stringify(gross);
  const ripple = { color: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,20,40,0.06)', foreground: true };
  return (
    <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
      <Pressable
        onPress={() => setOpen((v) => !v)}
        android_ripple={ripple}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${group.name}, from group. ${open ? 'Hide' : 'Show'} expenses.`}
        className="flex-row items-center gap-3 p-3.5"
      >
        <Avatar name={group.name} emoji={group.emoji} color={group.color} />
        <View className="min-w-0 flex-1">
          <UIText numberOfLines={1} className="font-semibold">
            {group.name}
          </UIText>
          <UIText className="text-xs text-muted-fg">from group</UIText>
        </View>
        <BalanceLines map={net} variant="label" />
        {open ? <ChevronDown size={18} color={c.mutedFg} /> : <ChevronRight size={18} color={c.mutedFg} />}
      </Pressable>
      {open ? (
        <Animated.View entering={FadeIn.duration(160)} className="border-t border-border">
          {lines.map((line) => {
            const exp = data.expenses.find((e) => e.id === line.expenseId);
            if (!exp) return null;
            return (
              <Pressable key={line.expenseId} android_ripple={ripple} onPress={() => router.push(`/expense/${exp.id}`)} className="flex-row items-center gap-3 px-4 py-2.5">
                <CategoryIcon category={exp.category} size={16} color={c.mutedFg} />
                <View className="min-w-0 flex-1">
                  <UIText numberOfLines={1} className="text-sm">
                    {exp.title || getCategory(exp.category).label}
                  </UIText>
                  <UIText className="text-xs text-muted-fg">{humaneDate(exp.occurredOn)}</UIText>
                </View>
                <UIText className={cn('text-sm font-semibold', line.delta > 0 ? 'text-credit' : line.delta < 0 ? 'text-debt' : 'text-muted-fg')}>
                  {formatSigned(line.delta, line.currency, true)}
                </UIText>
                <ArrowUpRight size={14} color={c.mutedFg} />
              </Pressable>
            );
          })}
          {grossDiffers ? (
            <View className="border-t border-border px-4 py-2">
              <UIText className="text-xs text-muted-fg">
                {`Shared ${Object.entries(gross).map(([cur, v]) => formatSigned(v, cur, true)).join(' · ')}, settles at ${Object.entries(net).map(([cur, v]) => formatSigned(v, cur, true)).join(' · ')} (the rest nets out with others)`}
              </UIText>
            </View>
          ) : null}
          <Pressable android_ripple={ripple} onPress={() => router.push(`/group/${group.id}?tab=balances`)} className="flex-row items-center justify-between border-t border-border px-4 py-2.5">
            <UIText className="text-sm font-medium text-primary">Settle in group</UIText>
            <ChevronRight size={16} color={c.primary} />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}
