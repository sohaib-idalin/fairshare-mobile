import { View } from 'react-native';
import { Search } from 'lucide-react-native';
import { router } from 'expo-router';
import { TopBar } from '@/ui/TopBar';
import { IconButton } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { BalanceCard } from '@/ui/BalanceCard';
import { useAppData } from '@/data/useData';
import { overallTotals } from '@/data/select';
import { convertMapTo } from '@/domain/rates';
import { useSettings } from '@/features/settings/store';

function greeting(d = new Date()): string {
  const h = d.getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const data = useAppData();
  const { defaultCurrency, rates, displayName } = useSettings();
  const totals = overallTotals(data);
  const conv = convertMapTo(totals.net, defaultCurrency, rates);
  const many = Object.keys(totals.net).length > 1 || (Object.keys(totals.net)[0] ?? defaultCurrency) !== defaultCurrency;
  return (
    <View className="flex-1 bg-bg">
      <TopBar
        large
        title={displayName && displayName !== 'You' ? displayName : 'FairShare'}
        subtitle={greeting()}
        actions={<IconButton icon={Search} label="Search" onPress={() => router.push('/search')} />}
      />
      <Screen>
        <BalanceCard
          net={totals.net}
          owed={totals.owed}
          owe={totals.owe}
          converted={many ? { minor: conv.total, currency: defaultCurrency, approx: true } : undefined}
          meter={{ owed: convertMapTo(totals.owed, defaultCurrency, rates).total, owe: convertMapTo(totals.owe, defaultCurrency, rates).total }}
          onPressOwed={() => router.navigate('/friends')}
          onPressOwe={() => router.navigate('/friends')}
        />
      </Screen>
    </View>
  );
}
