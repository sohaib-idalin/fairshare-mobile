import { useState } from 'react';
import { View } from 'react-native';
import { Send, Trash2 } from 'lucide-react-native';
import { Text } from '@/ui/Text';
import { Avatar } from '@/ui/Avatar';
import { TextField } from '@/ui/TextField';
import { IconButton } from '@/ui/Button';
import { useLiveRead } from '@/data/useData';
import { db } from '@/data/db';
import { addComment, deleteComment, COMMENT_MAX } from '@/data/repos';
import { relativeTime } from '@/lib/dates';
import { useAuth } from '@/cloud/auth';

/** Comments on an expense in a shared group. They sync with everyone in it. */
export function ExpenseComments({ expenseId }: { expenseId: string }) {
  const myUid = useAuth((s) => s.user?.id);
  const [draft, setDraft] = useState('');
  const comments = useLiveRead(
    () =>
      db.comments
        .where('expenseId')
        .equals(expenseId)
        .allSync()
        .filter((c) => !c.deletedAt)
        .sort((a, b) => a.updatedAt - b.updatedAt),
    ['comments'],
    expenseId,
  );
  const post = async () => {
    if (!myUid || !draft.trim()) return;
    await addComment(expenseId, draft, myUid);
    setDraft('');
  };
  return (
    <View className="gap-2">
      <Text variant="label" tone="muted">
        Comments
      </Text>
      {comments.map((c) => (
        <View key={c.id} className="flex-row items-start gap-2.5">
          <Avatar name={c.authorName} size={28} />
          <View className="min-w-0 flex-1">
            <Text variant="caption" tone="muted">
              <Text variant="caption" weight="medium">
                {c.authorName}
              </Text>
              {`, ${relativeTime(new Date(c.createdAt).getTime())}`}
            </Text>
            <Text>{c.body}</Text>
          </View>
          {c.authorUid === myUid ? <IconButton icon={Trash2} label="Delete comment" size={32} onPress={() => void deleteComment(c.id)} /> : null}
        </View>
      ))}
      {myUid ? (
        <View className="flex-row items-center gap-2">
          <View className="min-w-0 flex-1">
            <TextField inSheet value={draft} maxLength={COMMENT_MAX} placeholder="Add a comment" onChangeText={setDraft} onSubmitEditing={() => void post()} returnKeyType="send" />
          </View>
          <IconButton icon={Send} label="Post comment" variant="tonal" onPress={() => void post()} />
        </View>
      ) : (
        <Text variant="caption" tone="muted">
          Sign in to comment.
        </Text>
      )}
    </View>
  );
}
