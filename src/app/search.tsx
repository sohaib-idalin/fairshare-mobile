import { View } from 'react-native';
import { Search as SearchIcon } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { EmptyState } from '@/ui/Controls';

export default function Search() {
  return (
    <View className="flex-1 bg-bg">
      <TopBar back title="Search" />
      <EmptyState icon={SearchIcon} title="Search" body="Find friends, groups, expenses and settings." />
    </View>
  );
}
