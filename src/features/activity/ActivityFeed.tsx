import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import type { ActivityEntry, ActivityKind } from '@/domain/types';
import { dayLabel, relativeTime } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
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
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { enter } from '../rows';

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
  const { c, reduceMotion } = useTheme();
  const [limit, setLimit] = useState(PAGE);
  if (entries.length === 0) return <Empty icon={<ActivityIcon size={30} color={c.primary} />} title="Nothing yet" body={emptyBody} />;
  const days: { day: string; items: ActivityEntry[] }[] = [];
  for (const e of entries.slice(0, limit)) {
    const d = dayLabel(localISO(e.ts));
    const last = days[days.length - 1];
    if (last && last.day === d) last.items.push(e);
    else days.push({ day: d, items: [e] });
  }
  let i = 0;
  return (
    <View style={{ gap: space.md }}>
      {days.map((grp) => (
        <View key={grp.day} style={{ gap: space.sm }}>
          <Text variant="label" tone="muted" accessibilityRole="header" style={{ paddingHorizontal: space.xs }}>
            {grp.day}
          </Text>
          {grp.items.map((e) => {
            const Icon = ICONS[e.kind] ?? ActivityIcon;
            const path = appPath(e.link);
            const unread = lastSeen !== undefined && e.ts > lastSeen;
            return (
              <Animated.View key={e.id} entering={enter(i++, reduceMotion)}>
                <PressableScale
                  disabled={!path}
                  onPress={() => path && router.push(path as never)}
                  accessibilityRole={path ? 'link' : 'text'}
                  style={{ flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}
                >
                  <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: unread ? c.primarySoft : c.muted, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon size={18} color={unread ? c.primary : c.mutedFg} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="bodyStrong" numberOfLines={2}>
                      {e.title}
                    </Text>
                    <Text variant="caption" tone="muted" numberOfLines={1}>
                      {[e.subtitle, relativeTime(e.ts)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {e.amountMinor !== undefined && e.currency ? <Amount minor={e.amountMinor} currency={e.currency} /> : null}
                </PressableScale>
              </Animated.View>
            );
          })}
        </View>
      ))}
      {entries.length > limit ? <Button label="Show older" kind="ghost" onPress={() => setLimit((l) => l + PAGE)} /> : null}
    </View>
  );
}
