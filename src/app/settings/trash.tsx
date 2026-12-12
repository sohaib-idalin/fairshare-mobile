import { View } from 'react-native';
import type { ReactNode } from 'react';
import { purgeExpense, purgeFriend, purgeGroup, purgeTransaction, restoreExpense, restoreFriend, restoreGroup, restoreTransaction } from '@/data/repos';
import { deletedExpenses, deletedFriends, deletedGroups, deletedTransactions, trashCount } from '@/data/select';
import { useAppData } from '@/data/useData';
import { formatMinor } from '@/domain/money';
import { Panel } from '@/features/settings/ui';
import { getCategory } from '@/shared/lib/categories';
import { relativeTime } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Empty } from '@/ui/Empty';
import { ArrowLeftRight, Receipt, RotateCcw, Trash2 } from '@/ui/Icon';
import { IconButton, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

function TrashRow({ leading, title, subtitle, onRestore, onPurge, first }: { leading: ReactNode; title: string; subtitle: string; onRestore: () => void; onPurge: () => void; first: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: space.md, paddingRight: space.xs, paddingVertical: space.sm, borderTopWidth: first ? 0 : 1, borderTopColor: c.border, minHeight: 60 }}>
      {leading}
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <IconButton label={`Restore ${title}`} onPress={onRestore}>
        <RotateCcw size={19} color={c.primary} />
      </IconButton>
      <IconButton label={`Delete ${title} forever`} onPress={onPurge}>
        <Trash2 size={19} color={c.debt} />
      </IconButton>
    </View>
  );
}

function RoundIcon({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.muted, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
}

export default function TrashPage() {
  const { c } = useTheme();
  const data = useAppData();
  if (!data) return <Screen title="Trash" back>{null}</Screen>;
  const friends = deletedFriends(data);
  const groups = deletedGroups(data);
  const txns = deletedTransactions(data);
  const expenses = deletedExpenses(data);
  const total = trashCount(data);
  const ago = (iso: string | null) => (iso ? `Deleted ${relativeTime(new Date(iso).getTime())}` : '');
  const friendName = (id: string) => data.friends.find((f) => f.id === id)?.name ?? 'Someone';
  const groupName = (id: string) => data.groups.find((g) => g.id === id)?.name ?? 'a group';

  const purge = async (label: string, fn: () => Promise<void>) => {
    if (!(await confirm({ title: 'Delete forever?', message: `Permanently remove ${label}. This can’t be undone.`, confirmLabel: 'Delete forever', destructive: true }))) return;
    await fn();
    toast('Permanently deleted');
  };
  const empty = async () => {
    if (!(await confirm({ title: 'Empty the trash?', message: `Permanently delete all ${total} ${total === 1 ? 'item' : 'items'} in the trash. This can’t be undone.`, confirmLabel: 'Empty trash', destructive: true }))) return;
    for (const f of friends) await purgeFriend(f.id);
    for (const g of groups) await purgeGroup(g.id);
    for (const t of txns) await purgeTransaction(t.id);
    for (const e of expenses) await purgeExpense(e.id);
    toast('Trash emptied');
  };

  return (
    <Screen title="Trash" subtitle="Deleted items are kept 90 days" back right={total > 0 ? <Button label="Empty" size="sm" kind="ghost" onPress={() => void empty()} /> : undefined}>
      {total === 0 ? <Empty icon={<Trash2 size={28} color={c.primary} />} title="Trash is empty" body="Deleted friends, groups and entries show up here so you can restore them." /> : null}
      {friends.length > 0 ? (
        <Panel title="Friends">
          {friends.map((f, i) => (
            <TrashRow
              key={f.id}
              first={i === 0}
              leading={<Avatar name={f.name} color={f.avatarColor} size={40} />}
              title={f.name}
              subtitle={ago(f.deletedAt)}
              onRestore={() => void restoreFriend(f.id).then((r) => toast(r.ok ? `Restored ${f.name}` : r.reason))}
              onPurge={() => void purge(f.name, () => purgeFriend(f.id))}
            />
          ))}
        </Panel>
      ) : null}
      {groups.length > 0 ? (
        <Panel title="Groups">
          {groups.map((g, i) => (
            <TrashRow
              key={g.id}
              first={i === 0}
              leading={<RoundIcon>{g.emoji ? <Text>{g.emoji}</Text> : <Text variant="bodyStrong">{g.name.slice(0, 1).toUpperCase()}</Text>}</RoundIcon>}
              title={g.name}
              subtitle={ago(g.deletedAt)}
              onRestore={() => void restoreGroup(g.id).then((r) => toast(r.ok ? `Restored ${g.name}` : r.reason))}
              onPurge={() => void purge(g.name, () => purgeGroup(g.id))}
            />
          ))}
        </Panel>
      ) : null}
      {txns.length > 0 ? (
        <Panel title="Transactions">
          {txns.map((t, i) => (
            <TrashRow
              key={t.id}
              first={i === 0}
              leading={
                <RoundIcon>
                  <ArrowLeftRight size={18} color={c.mutedFg} />
                </RoundIcon>
              }
              title={`${formatMinor(t.amountMinor, t.currency)} · ${friendName(t.friendId)}`}
              subtitle={`${t.note || t.type} · ${ago(t.deletedAt)}`}
              onRestore={() => void restoreTransaction(t.id).then(() => toast('Restored'))}
              onPurge={() => void purge('this transaction', () => purgeTransaction(t.id))}
            />
          ))}
        </Panel>
      ) : null}
      {expenses.length > 0 ? (
        <Panel title="Expenses">
          {expenses.map((e, i) => (
            <TrashRow
              key={e.id}
              first={i === 0}
              leading={
                <RoundIcon>
                  <Receipt size={18} color={c.mutedFg} />
                </RoundIcon>
              }
              title={`${formatMinor(e.amountMinor, e.currency)} · ${e.title || getCategory(e.category).label}`}
              subtitle={`${groupName(e.groupId)} · ${ago(e.deletedAt)}`}
              onRestore={() => void restoreExpense(e.id).then(() => toast('Restored'))}
              onPurge={() => void purge('this expense', () => purgeExpense(e.id))}
            />
          ))}
        </Panel>
      ) : null}
    </Screen>
  );
}
