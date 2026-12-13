import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { ArrowLeftRight, Receipt, RotateCcw, Trash2, type LucideIcon } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { Icon } from '@/ui/Icon';
import { Avatar } from '@/ui/Avatar';
import { Money } from '@/ui/Money';
import { Button, IconButton } from '@/ui/Button';
import { EmptyState } from '@/ui/Controls';
import { ConfirmDialog } from '@/ui/Dialog';
import { useToast } from '@/ui/Toast';
import { useAppData } from '@/data/useData';
import { deletedExpenses, deletedFriends, deletedGroups, deletedTransactions, trashCount } from '@/data/select';
import {
  purgeExpense,
  purgeFriend,
  purgeGroup,
  purgeTransaction,
  restoreExpense,
  restoreFriend,
  restoreGroup,
  restoreTransaction,
} from '@/data/repos';
import { getCategory } from '@/domain/categories';
import { relativeTime } from '@/lib/dates';

type Target = { kind: 'friend' | 'group' | 'txn' | 'expense'; id: string; label: string };

export default function TrashScreen() {
  const data = useAppData();
  const toast = useToast();
  const [purge, setPurge] = useState<Target | null>(null);
  const [emptyAll, setEmptyAll] = useState(false);

  const friends = deletedFriends(data);
  const groups = deletedGroups(data);
  const txns = deletedTransactions(data);
  const expenses = deletedExpenses(data);
  const total = trashCount(data);

  const ago = (iso: string | null) => (iso ? `Deleted ${relativeTime(new Date(iso).getTime())}` : '');
  const friendName = (id: string) => data.friends.find((f) => f.id === id)?.name ?? 'Someone';
  const groupName = (id: string) => data.groups.find((g) => g.id === id)?.name ?? 'a group';

  const doPurge = async (t: Target) => {
    if (t.kind === 'friend') await purgeFriend(t.id);
    else if (t.kind === 'group') await purgeGroup(t.id);
    else if (t.kind === 'txn') await purgeTransaction(t.id);
    else await purgeExpense(t.id);
    toast('Deleted for good');
  };

  return (
    <View className="flex-1 bg-bg" testID="trash-screen">
      <TopBar
        back
        title="Trash"
        subtitle="Deleted items are kept for 90 days"
        actions={total > 0 ? <Button variant="ghost" size="sm" label="Empty" onPress={() => setEmptyAll(true)} testID="trash-empty" /> : undefined}
      />
      <Screen className="px-5 pt-2" bottomSpace={32}>
        {total === 0 ? (
          <EmptyState icon={Trash2} title="Trash is empty" body="Deleted friends, groups and entries show up here, so you can bring them back." />
        ) : (
          <View className="gap-6">
            <Part title="Friends" count={friends.length}>
              {friends.map((f) => (
                <TrashRow
                  key={f.id}
                  leading={<Avatar name={f.name} color={f.avatarColor} size={40} />}
                  title={f.name}
                  subtitle={ago(f.deletedAt)}
                  onRestore={async () => {
                    const res = await restoreFriend(f.id);
                    toast(res.ok ? `${f.name} is back` : res.reason);
                  }}
                  onPurge={() => setPurge({ kind: 'friend', id: f.id, label: f.name })}
                />
              ))}
            </Part>
            <Part title="Groups" count={groups.length}>
              {groups.map((g) => (
                <TrashRow
                  key={g.id}
                  leading={<Avatar name={g.name} emoji={g.emoji} color={g.color} size={40} />}
                  title={g.name}
                  subtitle={ago(g.deletedAt)}
                  onRestore={async () => {
                    const res = await restoreGroup(g.id);
                    toast(res.ok ? `${g.name} is back` : res.reason);
                  }}
                  onPurge={() => setPurge({ kind: 'group', id: g.id, label: g.name })}
                />
              ))}
            </Part>
            <Part title="Payments with friends" count={txns.length}>
              {txns.map((t) => (
                <TrashRow
                  key={t.id}
                  leading={<Round icon={ArrowLeftRight} />}
                  title={friendName(t.friendId)}
                  amount={<Money minor={t.amountMinor} currency={t.currency} variant="label" weight="semibold" />}
                  subtitle={`${t.note || 'Payment'} · ${ago(t.deletedAt)}`}
                  onRestore={async () => {
                    await restoreTransaction(t.id);
                    toast('Payment is back');
                  }}
                  onPurge={() => setPurge({ kind: 'txn', id: t.id, label: 'this payment' })}
                />
              ))}
            </Part>
            <Part title="Expenses" count={expenses.length}>
              {expenses.map((e) => (
                <TrashRow
                  key={e.id}
                  leading={<Round icon={Receipt} />}
                  title={e.title || getCategory(e.category).label}
                  amount={<Money minor={e.amountMinor} currency={e.currency} variant="label" weight="semibold" />}
                  subtitle={`${groupName(e.groupId)} · ${ago(e.deletedAt)}`}
                  onRestore={async () => {
                    await restoreExpense(e.id);
                    toast('Expense is back');
                  }}
                  onPurge={() => setPurge({ kind: 'expense', id: e.id, label: 'this expense' })}
                />
              ))}
            </Part>
          </View>
        )}
      </Screen>

      <ConfirmDialog
        open={purge !== null}
        title="Delete for good?"
        body={`This removes ${purge?.label ?? 'it'} from this phone. It can't be brought back.`}
        confirmLabel="Delete for good"
        danger
        onCancel={() => setPurge(null)}
        onConfirm={async () => {
          const t = purge;
          setPurge(null);
          if (t) await doPurge(t);
        }}
      />
      <ConfirmDialog
        open={emptyAll}
        title="Empty the trash?"
        body={`All ${total} ${total === 1 ? 'item' : 'items'} in the trash are deleted for good. They can't be brought back.`}
        confirmLabel="Empty trash"
        danger
        onCancel={() => setEmptyAll(false)}
        onConfirm={async () => {
          setEmptyAll(false);
          for (const f of friends) await purgeFriend(f.id);
          for (const g of groups) await purgeGroup(g.id);
          for (const t of txns) await purgeTransaction(t.id);
          for (const e of expenses) await purgeExpense(e.id);
          toast('Trash emptied');
        }}
      />
    </View>
  );
}

function Part({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <View className="gap-2">
      <Text variant="label" weight="semibold" tone="muted" className="px-1">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Round({ icon }: { icon: LucideIcon }) {
  return (
    <View className="h-10 w-10 items-center justify-center rounded-full bg-muted">
      <Icon icon={icon} size={18} tone="muted-fg" />
    </View>
  );
}

function TrashRow({
  leading,
  title,
  subtitle,
  amount,
  onRestore,
  onPurge,
}: {
  leading: ReactNode;
  title: string;
  subtitle: string;
  amount?: ReactNode;
  onRestore: () => void;
  onPurge: () => void;
}) {
  return (
    <View className="flex-row items-center gap-3 rounded-lg border border-border/60 bg-surface py-2.5 pl-3 pr-1.5" testID={`trash-row-${title}`}>
      {leading}
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          <Text weight="medium" numberOfLines={1} className="flex-shrink">
            {title}
          </Text>
          {amount}
        </View>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <IconButton icon={RotateCcw} label={`Restore ${title}`} tone="primary" onPress={onRestore} testID={`trash-restore-${title}`} />
      <IconButton icon={Trash2} label={`Delete ${title} for good`} tone="muted-fg" onPress={onPurge} />
    </View>
  );
}
