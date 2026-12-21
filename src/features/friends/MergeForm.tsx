import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { ArrowLeft, GitMerge } from 'lucide-react-native';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Controls';
import { Avatar } from '@/ui/Avatar';
import { BalanceLines } from '@/ui/Money';
import { SearchField } from '@/ui/SearchField';
import { Pressable } from '@/ui/Pressable';
import { Icon } from '@/ui/Icon';
import { useToast } from '@/ui/Toast';
import { mergeFriends } from '@/data/repos';
import { activeFriends, combinedNetFor } from '@/data/select';
import { useAppData } from '@/data/useData';
import { mergeCurrencyMaps, nonZero } from '@/domain/balance';
import type { Friend } from '@/domain/types';

/** Merge a duplicate into this friend: its history and group links move here, the duplicate goes to Trash. */
export function MergeForm({ friend, onClose }: { friend: Friend; onClose: () => void }) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const data = useAppData();
  const [query, setQuery] = useState('');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [keep, setKeep] = useState<'current' | 'picked'>('current');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sheet.current?.present();
  }, []);

  const candidates = useMemo(() => activeFriends(data).filter((f) => f.id !== friend.id), [data, friend.id]);
  const shown = candidates.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));
  const picked = candidates.find((f) => f.id === pickedId) ?? null;
  const preview = useMemo(() => {
    if (!picked) return null;
    const live = data.transactions.filter((t) => !t.deletedAt);
    return {
      moved: live.filter((t) => t.friendId === picked.id).length,
      links: data.members.filter((m) => m.linkedFriendId === picked.id).length,
      merged: nonZero(mergeCurrencyMaps(combinedNetFor(data, friend.id), combinedNetFor(data, picked.id))),
    };
  }, [picked, data, friend.id]);
  const survivor = keep === 'current' ? friend.name : (picked?.name ?? friend.name);

  const confirm = async () => {
    if (!picked || saving) return;
    setSaving(true);
    try {
      const res = await mergeFriends(friend.id, picked.id, survivor);
      if (!res.ok) return toast(res.reason);
      toast(`Merged into ${survivor}`);
      sheet.current?.dismiss();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet ref={sheet} title="Merge a duplicate" onDismiss={onClose}>
      <View className="gap-4">
        <Text variant="label" tone="muted" weight="normal">
          Pick a duplicate of {friend.name}. Its transactions and group links move here, and the duplicate goes to Trash.
        </Text>
        {!picked ? (
          <>
            <SearchField value={query} onChange={setQuery} placeholder="Search friends" />
            <View className="gap-1.5">
              {shown.map((f) => (
                <Pressable key={f.id} onPress={() => setPickedId(f.id)} accessibilityRole="button" className="min-h-14 flex-row items-center gap-3 rounded-md border border-border/50 px-3">
                  <Avatar name={f.name} color={f.avatarColor} size={32} />
                  <Text variant="title" className="flex-1" numberOfLines={1}>
                    {f.name}
                  </Text>
                </Pressable>
              ))}
              {shown.length === 0 ? (
                <Text tone="muted" className="py-6 text-center">
                  {candidates.length === 0 ? 'There are no other friends to merge.' : `No friends match “${query}”.`}
                </Text>
              ) : null}
            </View>
          </>
        ) : (
          <>
            <View className="flex-row items-center justify-center gap-4 rounded-md bg-muted/40 p-3">
              <View className="items-center gap-1">
                <Avatar name={picked.name} color={picked.avatarColor} size={36} />
                <Text variant="label" numberOfLines={1}>
                  {picked.name}
                </Text>
              </View>
              <Icon icon={GitMerge} size={20} tone="primary" />
              <View className="items-center gap-1">
                <Avatar name={friend.name} color={friend.avatarColor} size={36} />
                <Text variant="label" weight="semibold" numberOfLines={1}>
                  {friend.name}
                </Text>
              </View>
            </View>
            {preview ? (
              <View className="gap-2 rounded-md border border-border/50 p-3">
                <View className="flex-row justify-between">
                  <Text variant="label" tone="muted" weight="normal">Transactions moved</Text>
                  <Text variant="label">{preview.moved}</Text>
                </View>
                <View className="flex-row justify-between">
                  <Text variant="label" tone="muted" weight="normal">Group links moved</Text>
                  <Text variant="label">{preview.links}</Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text variant="label" tone="muted" weight="normal">Combined balance</Text>
                  <BalanceLines map={preview.merged} variant="label" />
                </View>
              </View>
            ) : null}
            <View className="gap-1.5">
              <Text variant="label" weight="semibold">Keep which name?</Text>
              <View className="flex-row flex-wrap gap-2">
                <Chip label={friend.name} selected={keep === 'current'} onPress={() => setKeep('current')} />
                <Chip label={picked.name} selected={keep === 'picked'} onPress={() => setKeep('picked')} />
              </View>
            </View>
            <Button label="Pick someone else" icon={ArrowLeft} variant="ghost" onPress={() => setPickedId(null)} />
          </>
        )}
        <View className="flex-row gap-2 pt-1">
          <Button label="Cancel" variant="ghost" className="flex-1" onPress={() => sheet.current?.dismiss()} />
          <Button label="Merge" icon={GitMerge} className="flex-1" loading={saving} disabled={!picked} onPress={() => void confirm()} />
        </View>
      </View>
    </Sheet>
  );
}
