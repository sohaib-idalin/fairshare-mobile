import { useState } from 'react';
import { router } from 'expo-router';
import { activeFriends, combinedNetFor, magnitude } from '@/data/select';
import { useAppData } from '@/data/useData';
import { useTheme } from '@/theme/theme';
import { Button } from '@/ui/Button';
import { Empty } from '@/ui/Empty';
import { Field } from '@/ui/Field';
import { Plus, Users } from '@/ui/Icon';
import { IconButton, Screen } from '@/ui/Screen';
import { AddFriendSheet } from '@/features/FriendSheets';
import { BalanceRow } from '@/features/rows';

export default function Friends() {
  const data = useAppData();
  const { c } = useTheme();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const friends = data
    ? activeFriends(data)
        .map((f) => ({ f, net: combinedNetFor(data, f.id) }))
        .filter(({ f }) => f.name.toLowerCase().includes(q.trim().toLowerCase()))
        .sort((a, b) => Number(b.f.pinned) - Number(a.f.pinned) || magnitude(b.net) - magnitude(a.net) || a.f.name.localeCompare(b.f.name))
    : [];
  const none = data && activeFriends(data).length === 0;
  return (
    <Screen
      title="Friends"
      right={
        <IconButton label="Add a friend" onPress={() => setAdding(true)}>
          <Plus size={20} color={c.fg} />
        </IconButton>
      }
    >
      {none ? (
        <Empty icon={<Users size={30} color={c.primary} />} title="No friends yet" body="Add the people you share costs with." action={<Button label="Add a friend" onPress={() => setAdding(true)} />} />
      ) : (
        <>
          <Field label="Search friends" value={q} onChangeText={setQ} placeholder="Name" />
          {friends.map(({ f, net }, i) => (
            <BalanceRow key={f.id} index={i} name={f.name} color={f.avatarColor} net={net} onPress={() => router.push(`/friend/${f.id}`)} />
          ))}
        </>
      )}
      <AddFriendSheet visible={adding} onClose={() => setAdding(false)} />
    </Screen>
  );
}
