import { View } from 'react-native';
import { Boxes } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { EmptyState } from '@/ui/Controls';
import { Button } from '@/ui/Button';
import { ListGroup } from '@/ui/Card';
import { ListRow } from '@/ui/ListRow';
import { Avatar } from '@/ui/Avatar';
import { BalanceLines } from '@/ui/Money';
import { useAppData } from '@/data/useData';
import { activeGroups, yourGroupNet } from '@/data/select';
import { useQuickAdd } from '@/features/quickadd/store';

export default function Groups() {
  const data = useAppData();
  const open = useQuickAdd((s) => s.open);
  const groups = activeGroups(data);
  return (
    <View className="flex-1 bg-bg">
      <TopBar large title="Groups" />
      <Screen>
        {groups.length === 0 ? (
          <EmptyState icon={Boxes} title="No groups yet" body="Make a group for a trip, a flat or an event.">
            <Button label="New group" onPress={() => open({ type: 'newGroup' })} />
          </EmptyState>
        ) : (
          <ListGroup>
            {groups.map((g) => (
              <ListRow
                key={g.id}
                title={g.name}
                leading={<Avatar name={g.name} emoji={g.emoji} color={g.color} />}
                trailing={<BalanceLines map={yourGroupNet(data, g.id)} />}
              />
            ))}
          </ListGroup>
        )}
      </Screen>
    </View>
  );
}
