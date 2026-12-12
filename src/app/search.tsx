import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { activeFriends, activeGroups, combinedNetFor } from '@/data/select';
import { useAppData } from '@/data/useData';
import { getCategory } from '@/shared/lib/categories';
import { humaneDate } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import {
  Activity,
  ArrowLeftRight,
  CategoryIcon,
  ChevronRight,
  CloudUpload,
  Home,
  Receipt,
  Settings,
  Trash2,
  UserPlus,
  Users,
  UsersRound,
} from '@/ui/Icon';
import { Amount, BalanceLines } from '@/ui/Money';
import { SearchBox } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { Screen, SectionLabel } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { GroupIcon, useQuickAdd } from '@/features/quickadd';
import type { QuickAddFlow } from '@/features/quickadd';

interface Item {
  id: string;
  label: string;
  sublabel?: string | undefined;
  leading: React.ReactNode;
  trailing?: React.ReactNode;
  run: () => void;
}

function ResultRow({ item }: { item: Item }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={item.sublabel ? `${item.label}, ${item.sublabel}` : item.label}
      onPress={item.run}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 56 }}
    >
      {item.leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {item.label}
        </Text>
        {item.sublabel ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {item.sublabel}
          </Text>
        ) : null}
      </View>
      {item.trailing ?? <ChevronRight size={18} color={c.mutedFg} />}
    </PressableScale>
  );
}

function IconDot({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  return <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
}

/** Find any friend, group or expense, or jump to an action. */
export default function SearchScreen() {
  const data = useAppData();
  const { c } = useTheme();
  const quick = useQuickAdd((s) => s.open);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const match = (s: string | undefined | null) => !q || (s ?? '').toLowerCase().includes(q);

  const act = (flow: QuickAddFlow) => () => {
    router.back();
    quick(flow);
  };
  const go = (href: Href) => () => router.replace(href);
  const icon = (I: typeof Home) => (
    <IconDot>
      <I size={18} color={c.primary} />
    </IconDot>
  );

  const actions: Item[] = (
    [
      { id: 'a-txn', label: 'Add transaction', sublabel: 'Money between you and a friend', leading: icon(ArrowLeftRight), run: act('pickFriend') },
      { id: 'a-exp', label: 'Add expense', sublabel: 'Split a bill in a group', leading: icon(Receipt), run: act('pickGroup') },
      { id: 'a-nf', label: 'New friend', leading: icon(UserPlus), run: act('newFriend') },
      { id: 'a-ng', label: 'New group', leading: icon(UsersRound), run: act('newGroup') },
      { id: 'n-home', label: 'Go to Home', leading: icon(Home), run: go('/') },
      { id: 'n-fr', label: 'Go to Friends', leading: icon(Users), run: go('/friends') },
      { id: 'n-gr', label: 'Go to Groups', leading: icon(UsersRound), run: go('/groups') },
      { id: 'n-act', label: 'Go to Activity', leading: icon(Activity), run: go('/activity') },
      { id: 'n-set', label: 'Go to Settings', leading: icon(Settings), run: go('/settings') },
      { id: 'n-bk', label: 'Backups', leading: icon(CloudUpload), run: go('/settings/backups') },
      { id: 'n-tr', label: 'Trash', leading: icon(Trash2), run: go('/settings/trash') },
    ] as Item[]
  ).filter((a) => match(a.label));

  const friends: Item[] = data
    ? activeFriends(data)
        .filter((f) => match(f.name) || match(f.phone) || match(f.note))
        .slice(0, 20)
        .map((f) => ({
          id: f.id,
          label: f.name,
          sublabel: 'Friend',
          leading: <Avatar name={f.name} color={f.avatarColor} size={40} />,
          trailing: <BalanceLines map={combinedNetFor(data, f.id)} variant="label" emptyLabel="Square" />,
          run: go(`/friend/${f.id}`),
        }))
    : [];

  const groups: Item[] = data
    ? activeGroups(data)
        .filter((g) => match(g.name))
        .slice(0, 20)
        .map((g) => ({ id: g.id, label: g.name, sublabel: 'Group', leading: <GroupIcon emoji={g.emoji} size={40} />, run: go(`/group/${g.id}`) }))
    : [];

  // Expenses only once something is typed, or the list is endless.
  const expenses: Item[] =
    data && q.length >= 2
      ? data.expenses
          .filter((e) => !e.deletedAt && (match(e.title) || match(e.note) || match(getCategory(e.category).label)))
          .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
          .slice(0, 20)
          .map((e) => {
            const group = data.groups.find((g) => g.id === e.groupId);
            return {
              id: e.id,
              label: e.title || getCategory(e.category).label,
              sublabel: `${group?.name ?? 'Group'} · ${humaneDate(e.occurredOn)}`,
              leading: (
                <IconDot>
                  <CategoryIcon category={e.category} size={18} color={c.primary} />
                </IconDot>
              ),
              trailing: <Amount minor={e.amountMinor} currency={e.currency} variant="label" />,
              run: go(`/expense/${e.id}`),
            };
          })
      : [];

  const sections: [string, Item[]][] = (
    [
      ['Actions', actions],
      ['Friends', friends],
      ['Groups', groups],
      ['Expenses', expenses],
    ] as [string, Item[]][]
  ).filter(([, items]) => items.length > 0);

  return (
    <Screen title="Search" back tabPadding={false}>
      <SearchBox value={query} onChangeText={setQuery} placeholder="Friends, groups, expenses or actions" autoFocus />
      {sections.length === 0 ? (
        <Text tone="muted" center style={{ marginTop: space.xl }}>
          Nothing matches “{query.trim()}”.
        </Text>
      ) : (
        sections.map(([title, items]) => (
          <View key={title} style={{ gap: space.sm }}>
            <SectionLabel>{title}</SectionLabel>
            {items.map((i) => (
              <ResultRow key={i.id} item={i} />
            ))}
          </View>
        ))
      )}
    </Screen>
  );
}
