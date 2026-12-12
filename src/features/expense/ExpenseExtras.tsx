import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/cloud/auth';
import { db } from '@/data/db';
import { addComment, COMMENT_MAX, deleteComment } from '@/data/repos';
import { useLiveQuery } from '@/data/useData';
import type { EditHistoryEntry, ExpenseComment } from '@/domain/types';
import { relativeTime } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { confirm } from '@/ui/confirm';
import { Field } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { History, Send, Trash2 } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { SectionLabel } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

const FIELD_LABELS: Record<string, string> = {
  amountMinor: 'Amount',
  amount: 'Amount',
  currency: 'Currency',
  title: 'Title',
  category: 'Category',
  occurredOn: 'Date',
  note: 'Note',
  payers: 'Who paid',
  splits: 'Split',
  splitMethod: 'Split method',
  type: 'Kind',
  rate: 'Exchange rate',
};

/** Comments on an expense in a shared group. Only signed-in people can post. */
export function ExpenseComments({ expenseId }: { expenseId: string }) {
  const { c } = useTheme();
  const uid = useAuth((s) => s.user?.id);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const comments = useLiveQuery(
    async () => (await db.comments.where('expenseId').equals(expenseId).toArray()).filter((x: ExpenseComment) => !x.deletedAt).sort((a: ExpenseComment, b: ExpenseComment) => a.createdAt.localeCompare(b.createdAt)),
    [expenseId],
  );

  const post = async () => {
    if (!uid || !text.trim()) return;
    setBusy(true);
    try {
      const made = await addComment(expenseId, text, uid);
      if (made) {
        setText('');
        haptic.light();
      }
    } catch {
      haptic.warn();
      toast('Couldn’t post the comment. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.sm }}>
      <SectionLabel>{`Comments${comments?.length ? ` (${comments.length})` : ''}`}</SectionLabel>
      {comments?.length === 0 ? (
        <Text variant="caption" tone="muted">
          No comments yet.
        </Text>
      ) : null}
      {comments?.map((cm) => {
        const mine = cm.authorUid === uid;
        return (
          <View key={cm.id} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
            <Avatar name={cm.authorName} size={30} />
            <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: radius.md, padding: space.sm, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>
                  {mine ? 'You' : cm.authorName}
                </Text>
                <Text variant="caption" tone="muted">
                  {relativeTime(Date.parse(cm.createdAt))}
                </Text>
              </View>
              <Text selectable>{cm.body}</Text>
            </View>
            {mine ? (
              <PressableScale
                accessibilityLabel="Delete comment"
                hitSlop={8}
                onPress={async () => {
                  if (await confirm({ title: 'Delete this comment?', confirmLabel: 'Delete', destructive: true })) void deleteComment(cm.id);
                }}
                style={{ padding: 6 }}
              >
                <Trash2 size={16} color={c.mutedFg} />
              </PressableScale>
            ) : null}
          </View>
        );
      })}
      {uid ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Field label="Add a comment" value={text} onChangeText={(t) => setText(t.slice(0, COMMENT_MAX))} placeholder="Write something" multiline />
          </View>
          <PressableScale
            accessibilityLabel="Post comment"
            disabled={busy || !text.trim()}
            onPress={() => void post()}
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: text.trim() ? c.primary : c.muted, alignItems: 'center', justifyContent: 'center' }}
          >
            <Send size={20} color={text.trim() ? c.primaryFg : c.mutedFg} />
          </PressableScale>
        </View>
      ) : (
        <Text variant="caption" tone="muted">
          Sign in from Settings to comment.
        </Text>
      )}
    </View>
  );
}

/** The last ten changes made to an expense or payment, newest first. */
export function EditHistory({ entityId }: { entityId: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const entries = useLiveQuery(
    async () => (await db.editHistory.where('entityId').equals(entityId).toArray()).sort((a: EditHistoryEntry, b: EditHistoryEntry) => b.ts - a.ts).slice(0, 10),
    [entityId],
  );
  if (!entries?.length) return null;
  return (
    <View style={{ gap: space.sm }}>
      <PressableScale onPress={() => setOpen((v) => !v)} accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6 }}>
        <History size={16} color={c.primary} />
        <Text variant="bodyStrong" tone="primary">
          {open ? 'Hide changes' : `See ${entries.length} ${entries.length === 1 ? 'change' : 'changes'}`}
        </Text>
      </PressableScale>
      {open
        ? entries.map((e) => (
            <View key={e.id} style={{ backgroundColor: c.surface, borderRadius: radius.md, padding: space.sm, gap: 4 }}>
              <Text variant="caption" tone="muted">
                {e.by || 'Someone'} · {relativeTime(e.ts)}
              </Text>
              {e.changes.map((ch, i) => (
                <Text key={`${ch.field}-${i}`} variant="label">
                  {FIELD_LABELS[ch.field] ?? ch.field}: <Text variant="label" tone="muted" style={{ textDecorationLine: 'line-through' }}>{ch.from || 'none'}</Text> → {ch.to || 'none'}
                </Text>
              ))}
            </View>
          ))
        : null}
    </View>
  );
}
