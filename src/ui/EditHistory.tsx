import { View } from 'react-native';
import { History } from 'lucide-react-native';
import { db } from '@/data/db';
import { useLiveRead } from '@/data/useData';
import { relativeTime } from '@/lib/dates';
import type { AttachmentOwner } from '@/domain/types';
import { Text } from './Text';
import { Icon } from './Icon';

/** The last ten changes to an entry. Shows nothing when it was never edited. */
export function EditHistory({ entityType, entityId }: { entityType: AttachmentOwner; entityId: string }) {
  const entries = useLiveRead(
    () => db.editHistory.whereCompound('entityType', 'entityId').equals([entityType, entityId]).allSync().sort((a, b) => b.ts - a.ts),
    ['editHistory'],
    `${entityType}:${entityId}`,
  );
  if (entries.length === 0) return null;
  return (
    <View>
      <View className="mb-2 flex-row items-center gap-1.5">
        <Icon icon={History} size={14} tone="muted-fg" />
        <Text variant="label" weight="semibold" tone="muted">
          Edit history
        </Text>
      </View>
      <View className="gap-2">
        {entries.slice(0, 10).map((e) => (
          <View key={e.id} className="rounded-md bg-muted/50 p-2.5">
            <Text variant="caption" tone="muted" className="mb-1">
              {e.by} · {relativeTime(e.ts)}
            </Text>
            {e.changes.map((c, i) => (
              <Text key={i} variant="caption" numberOfLines={1}>
                <Text variant="caption" weight="medium">
                  {c.field.charAt(0).toUpperCase() + c.field.slice(1)}{' '}
                </Text>
                <Text variant="caption" tone="muted" style={{ textDecorationLine: 'line-through' }}>
                  {c.from}
                </Text>
                {' → '}
                {c.to}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
