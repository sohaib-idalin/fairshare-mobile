import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { IconCircle, Row } from '@/components/ui/row';
import { Text as UIText } from '@/components/ui/text';
import type { ActivityEntry, ActivityKind } from '@/domain/types';
import { dayLabel, relativeTime } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { Button } from '@/ui/Button';
import { Empty } from '@/ui/Empty';
import {
  Activity as ActivityIcon,
  ArchiveRestore,
  ArrowLeftRight,
  Bell,
  Boxes,
  Cloud,
  GitMerge,
  HandCoins,
  LogOut,
  Receipt,
  Share2,
  Trash2,
  UserPlus,
  type LucideIcon,
} from '@/ui/Icon';
import { Amount } from '@/ui/Money';

const ICONS: Record<ActivityKind, LucideIcon> = {
  'friend.add': UserPlus,
  'friend.merge': GitMerge,
  'friend.delete': Trash2,
  'txn.add': ArrowLeftRight,
  'txn.settle': HandCoins,
  'group.add': Boxes,
  'group.delete': Trash2,
  'expense.add': Receipt,
  'expense.settle': HandCoins,
  'reminder.sent': Bell,
  'sync.conflict': GitMerge,
  'share.start': Share2,
  'share.join': UserPlus,
  'share.leave': LogOut,
  'tier.change': Cloud,
  'backup.restore': ArchiveRestore,
};

/** Web links look like /friends/<id> or /groups/<id>/expense/<id>; turn them into the app's routes. */
export function appPath(link: string | undefined): string | null {
  if (!link) return null;
  const exp = link.match(/^\/groups\/[^/?#]+\/expense\/([^/?#]+)/);
  if (exp) return `/expense/${exp[1]}`;
  const m = link.match(/^\/(friends|groups)\/([^/?#]+)/);
  if (m) return `/${m[1] === 'friends' ? 'friend' : 'group'}/${m[2]}`;
  const s = link.match(/^\/settings\/(trash|backups|rates|account|privacy|notifications)/);
  if (s) return `/settings/${s[1]}`;
  return null;
}

function localISO(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const PAGE = 50;

/** Activity grouped by day. Used by the Activity tab and a group's Activity tab. */
export function ActivityFeed({ entries, emptyBody, lastSeen }: { entries: ActivityEntry[]; emptyBody: string; lastSeen?: number }) {
  const { c } = useTheme();
  const [limit, setLimit] = useState(PAGE);
  if (entries.length === 0) return <Empty icon={<ActivityIcon size={30} color={c.primary} />} title="Nothing yet" body={emptyBody} />;
  const days: { day: string; items: ActivityEntry[] }[] = [];
  for (const e of entries.slice(0, limit)) {
    const d = dayLabel(localISO(e.ts));
    const last = days[days.length - 1];
    if (last && last.day === d) last.items.push(e);
    else days.push({ day: d, items: [e] });
  }
  return (
    <View className="gap-4">
      {days.map((grp) => (
        <View key={grp.day}>
          <UIText accessibilityRole="header" className="mb-1.5 px-1 text-[13px] font-semibold text-muted-fg">
            {grp.day}
          </UIText>
          <View className="gap-2">
            {grp.items.map((e) => {
              const Icon = ICONS[e.kind] ?? ActivityIcon;
              const path = appPath(e.link);
              const unread = lastSeen !== undefined && e.ts > lastSeen;
              return (
                <Row
                  key={e.id}
                  {...(path ? { onPress: () => router.push(path as never) } : {})}
                  leading={
                    <IconCircle tone={unread ? 'primary' : 'muted'}>
                      <Icon size={18} color={unread ? c.primary : c.mutedFg} />
                    </IconCircle>
                  }
                  title={e.title}
                  subtitle={[e.subtitle, relativeTime(e.ts)].filter(Boolean).join(' · ')}
                  trailing={e.amountMinor !== undefined && e.currency ? <Amount minor={e.amountMinor} currency={e.currency} /> : undefined}
                />
              );
            })}
          </View>
        </View>
      ))}
      {entries.length > limit ? <Button label="Show older" kind="ghost" onPress={() => setLimit((l) => l + PAGE)} /> : null}
    </View>
  );
}
