import { View } from 'react-native';
import { Users } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { EmptyState } from '@/ui/Controls';
import { Button } from '@/ui/Button';
import { ListGroup } from '@/ui/Card';
import { ListRow } from '@/ui/ListRow';
import { Avatar } from '@/ui/Avatar';
import { BalanceLines } from '@/ui/Money';
import { useAppData } from '@/data/useData';
import { activeFriends, combinedNetFor } from '@/data/select';
import { useQuickAdd } from '@/features/quickadd/store';

export default function Friends() {
  const data = useAppData();
  const open = useQuickAdd((s) => s.open);
  const friends = activeFriends(data);
  return (
    <View className="flex-1 bg-bg">
      <TopBar large title="Friends" />
      <Screen>
        {friends.length === 0 ? (
          <EmptyState icon={Users} title="No friends yet" body="Add someone to start tracking who owes whom.">
            <Button label="Add a friend" onPress={() => open({ type: 'newFriend' })} />
          </EmptyState>
        ) : (
          <ListGroup>
            {friends.map((f) => (
              <ListRow
                key={f.id}
                title={f.name}
                leading={<Avatar name={f.name} color={f.avatarColor} />}
                trailing={<BalanceLines map={combinedNetFor(data, f.id)} />}
              />
            ))}
          </ListGroup>
        )}
      </Screen>
    </View>
  );
}
