import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { activeGroups, groupMembers, yourGroupNet } from '@/data/select';
import { useAppData } from '@/data/useData';
import { useTheme } from '@/theme/theme';
import { Button } from '@/ui/Button';
import { Empty } from '@/ui/Empty';
import { Plus, UsersRound } from '@/ui/Icon';
import { IconButton, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { NewGroupSheet } from '@/features/GroupSheets';
import { BalanceRow } from '@/features/rows';

export default function Groups() {
  const data = useAppData();
  const { c } = useTheme();
  const [creating, setCreating] = useState(false);
  const groups = data ? activeGroups(data) : [];
  return (
    <Screen
      title="Groups"
      right={
        <IconButton label="New group" onPress={() => setCreating(true)}>
          <Plus size={20} color={c.fg} />
        </IconButton>
      }
    >
      {data && groups.length === 0 ? (
        <Empty icon={<UsersRound size={30} color={c.primary} />} title="No groups yet" body="Trips, flatshares and dinners: split them in a group." action={<Button label="New group" onPress={() => setCreating(true)} />} />
      ) : (
        groups.map((g, i) => (
          <BalanceRow
            key={g.id}
            index={i}
            name={g.name}
            color={g.color}
            subtitle={`${data ? groupMembers(data, g.id).length : 0} people · ${g.currency}`}
            leading={
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                {g.emoji ? <Text variant="heading">{g.emoji}</Text> : <UsersRound size={22} color={c.primary} />}
              </View>
            }
            net={data ? yourGroupNet(data, g.id) : {}}
            onPress={() => router.push(`/group/${g.id}`)}
          />
        ))
      )}
      <NewGroupSheet visible={creating} onClose={() => setCreating(false)} onCreated={(g) => router.push(`/group/${g.id}`)} />
    </Screen>
  );
}
