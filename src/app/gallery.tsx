import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Bell, Plus, Receipt, Search, Settings, Trash2, Users } from 'lucide-react-native';
import { Text } from '@/ui/Text';
import { Button, IconButton } from '@/ui/Button';
import { Card, ListGroup } from '@/ui/Card';
import { ListRow } from '@/ui/ListRow';
import { Avatar, AvatarStack } from '@/ui/Avatar';
import { BalanceLines, Money, NetTotal } from '@/ui/Money';
import { CardRow } from '@/ui/CardRow';
import { BalanceCard } from '@/ui/BalanceCard';
import { Badge, Chip, EmptyState, SectionHeader, Segmented, Skeleton, Switch } from '@/ui/Controls';
import { TextField } from '@/ui/TextField';
import { TopBar } from '@/ui/TopBar';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { ConfirmDialog } from '@/ui/Dialog';
import { useToast } from '@/ui/Toast';
import { Bars, Donut } from '@/ui/Charts';
import { useTheme } from '@/ui/theme/ThemeProvider';

/**
 * The component gallery: every part of the kit on one of five pages, so each
 * can be checked on the emulator in light and dark before screens use it.
 * Opened with fairshare://gallery?page=<name>.
 */
export default function Gallery() {
  const { page = 'type' } = useLocalSearchParams<{ page?: string }>();
  return (
    <View className="flex-1 bg-bg">
      <TopBar title={`Gallery: ${page}`} back actions={<IconButton icon={Search} label="Search" />} />
      <ScrollView contentContainerClassName="px-4 pb-16">
        {page === 'type' && <TypePage />}
        {page === 'buttons' && <ButtonsPage />}
        {page === 'lists' && <ListsPage />}
        {page === 'money' && <MoneyPage />}
        {page === 'big' && <BigNumbersPage />}
        {page === 'overlays' && <OverlaysPage />}
      </ScrollView>
    </View>
  );
}

function TypePage() {
  const { c } = useTheme();
  const swatches = ['bg', 'surface', 'muted', 'border', 'primary', 'primary-soft', 'credit', 'credit-soft', 'debt', 'debt-soft', 'warn', 'warn-soft'];
  return (
    <View className="gap-1 pt-2">
      <Text variant="display">1,250.00</Text>
      <Text variant="headline">Headline 28</Text>
      <Text variant="title-lg">Title large 22</Text>
      <Text variant="title">Title 17, row names</Text>
      <Text variant="body">Body 15. Track who owes what, fully offline.</Text>
      <Text variant="label">Label 13, medium</Text>
      <Text variant="caption" tone="muted">
        Caption 12, muted
      </Text>
      <View className="mt-3 flex-row gap-4">
        <Text tone="primary" weight="semibold">
          Primary
        </Text>
        <Text tone="credit" weight="semibold">
          Owed to you
        </Text>
        <Text tone="debt" weight="semibold">
          You owe
        </Text>
        <Text tone="warn" weight="semibold">
          Warning
        </Text>
      </View>
      <View className="mt-4 flex-row flex-wrap gap-2">
        {swatches.map((s) => (
          <View key={s} className="items-center" style={{ width: 76 }}>
            <View className="h-12 w-full rounded-md border border-border" style={{ backgroundColor: c(s) }} />
            <Text variant="caption" tone="muted" className="mt-1">
              {s}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ButtonsPage() {
  const [seg, setSeg] = useState<'all' | 'owed' | 'owe'>('all');
  const [on, setOn] = useState(true);
  const [chip, setChip] = useState('All');
  return (
    <View className="gap-3 pt-2">
      <Button label="Add expense" icon={Plus} />
      <Button label="Settle up" variant="tonal" />
      <View className="flex-row flex-wrap gap-2">
        <Button label="Secondary" variant="secondary" size="sm" />
        <Button label="Outline" variant="outline" size="sm" />
        <Button label="Ghost" variant="ghost" size="sm" />
        <Button label="Delete" variant="danger" size="sm" icon={Trash2} />
      </View>
      <Button label="Saving" loading block />
      <Button label="Disabled" disabled block variant="secondary" />
      <Button label="Large primary" size="lg" block />
      <View className="flex-row gap-2">
        <IconButton icon={Bell} label="Notifications" />
        <IconButton icon={Settings} label="Settings" variant="secondary" />
        <IconButton icon={Plus} label="Add" variant="tonal" />
        <IconButton icon={Plus} label="Add" variant="primary" size={56} />
      </View>
      <Segmented
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'all', label: 'All' },
          { value: 'owed', label: 'Owed to you' },
          { value: 'owe', label: 'You owe' },
        ]}
      />
      <View className="flex-row flex-wrap gap-2">
        {['All', 'Food', 'Travel'].map((l) => (
          <Chip key={l} label={l} selected={chip === l} onPress={() => setChip(l)} {...(l === 'Food' ? { icon: Receipt, count: 4 } : {})} />
        ))}
      </View>
      <View className="flex-row items-center justify-between">
        <Text>Round balances</Text>
        <Switch value={on} onChange={setOn} label="Round balances" />
      </View>
      <View className="flex-row gap-2">
        <Badge label="3 new" />
        <Badge label="Owes you" tone="credit" />
        <Badge label="You owe" tone="debt" />
        <Badge label="Offline" tone="warn" />
        <Badge label="Archived" tone="muted" />
      </View>
    </View>
  );
}

function ListsPage() {
  return (
    <View>
      <SectionHeader title="Friends" action="See all" />
      <ListGroup>
        <ListRow title="Karim Benali" subtitle="Owes you" leading={<Avatar name="Karim Benali" />} trailing={<BalanceLines map={{ MAD: 45000 }} />} onPress={() => {}} />
        <ListRow title="Sara El Amrani" subtitle="You owe" leading={<Avatar name="Sara El Amrani" />} trailing={<BalanceLines map={{ MAD: -12050, EUR: 2000 }} />} onPress={() => {}} />
        <ListRow title="Youssef" subtitle="Settled up" leading={<Avatar name="Youssef" />} trailing={<BalanceLines map={{}} />} onPress={() => {}} />
      </ListGroup>
      <SectionHeader title="Groups" />
      <ListGroup>
        <ListRow
          title="Marrakech Trip"
          subtitle={
            <View className="mt-1 flex-row items-center gap-2">
              <AvatarStack names={['Karim', 'Sara', 'Youssef', 'Amine', 'Nora', 'You']} />
              <Text variant="caption" tone="muted">
                12 expenses
              </Text>
            </View>
          }
          leading={<Avatar name="Marrakech Trip" emoji="🏜️" size={44} />}
          trailing={<BalanceLines map={{ MAD: 82500 }} />}
          onPress={() => {}}
        />
      </ListGroup>
      <Card className="mt-6">
        <EmptyState icon={Users} title="No friends yet" body="Add someone to start tracking who owes what.">
          <Button label="Add friend" icon={Plus} />
        </EmptyState>
      </Card>
    </View>
  );
}

/** The largest amounts the app accepts, in every place that shows one. */
function BigNumbersPage() {
  const huge = 9876543210987; // 98,765,432,109.87
  return (
    <View className="gap-4 pt-2">
      <BalanceCard net={{ MAD: huge }} owed={{ MAD: huge }} owe={{ MAD: 123456789012 }} meter={{ owed: huge, owe: 123456789012 }} />
      <BalanceCard
        net={{ MAD: -huge, EUR: 4500000000 }}
        owed={{ EUR: 4500000000, USD: 99999999999 }}
        owe={{ MAD: huge }}
        converted={{ minor: -huge, currency: 'MAD', approx: true }}
        meter={{ owed: 4500000000, owe: huge }}
      />
      <CardRow
        title="Karim Benali with a long name"
        subtitle="+98,765,432,109.87 · −1,234,567.00"
        leading={<Avatar name="Karim Benali" />}
        trailing={<BalanceLines map={{ MAD: huge, EUR: -123456789012 }} />}
        onPress={() => {}}
        accessibilityLabel="Karim"
      />
      <CardRow title="Trip" leading={<Avatar name="Trip" />} trailing={<BalanceLines map={{ JPY: 9999999999999 }} />} onPress={() => {}} accessibilityLabel="Trip" />
      <Card className="flex-row items-center gap-3 p-4">
        <View className="min-w-0 flex-1">
          <Text variant="title" numberOfLines={1}>
            Villa for the whole family
          </Text>
          <Text variant="caption" tone="muted">
            Paid by you
          </Text>
        </View>
        <View className="max-w-[50%] items-end">
          <Money minor={huge} currency="MAD" variant="title" />
          <Money minor={-huge} currency="MAD" tone="signed" showPlus variant="caption" weight="semibold" />
        </View>
      </Card>
      <Card className="flex-row items-center justify-between gap-3 p-4">
        <Text variant="label" weight="semibold" tone="primary" className="shrink">
          Your net across all groups
        </Text>
        <View className="min-w-0 flex-1">
          <NetTotal map={{ MAD: huge, EUR: -4500000000 }} defaultCurrency="MAD" rates={{ EUR: '10.8' }} />
        </View>
      </Card>
    </View>
  );
}

function MoneyPage() {
  const { c } = useTheme();
  return (
    <View className="gap-4 pt-2">
      <BalanceCard
        net={{ MAD: 125000 }}
        owed={{ MAD: 180000 }}
        owe={{ MAD: 55000 }}
        meter={{ owed: 180000, owe: 55000 }}
      />
      <BalanceCard
        net={{ MAD: -32000, EUR: 4500 }}
        owed={{ EUR: 4500 }}
        owe={{ MAD: 32000 }}
        converted={{ minor: -27150, currency: 'MAD', approx: true }}
        meter={{ owed: 48500, owe: 32000 }}
      />
      <Card className="flex-row items-center justify-between p-4">
        <Money minor={-4999} currency="USD" tone="signed" variant="title" />
        <Money minor={4999} currency="EUR" tone="signed" showPlus variant="title" />
        <Money minor={0} currency="MAD" tone="signed" variant="title" />
      </Card>
      <Card className="flex-row items-center gap-5 p-4">
        <Donut
          center="4,820 MAD"
          slices={[
            { label: 'Food', value: 2100, color: c('primary') },
            { label: 'Travel', value: 1500, color: c('credit') },
            { label: 'Stay', value: 900, color: c('warn') },
            { label: 'Other', value: 320, color: c('muted-fg') },
          ]}
        />
        <Bars
          height={120}
          data={[
            { label: 'Aug', value: 900 },
            { label: 'Sep', value: 1400 },
            { label: 'Oct', value: 600 },
            { label: 'Nov', value: 1900 },
          ]}
        />
      </Card>
    </View>
  );
}

function OverlaysPage() {
  const sheet = useRef<SheetRef>(null);
  const [dialog, setDialog] = useState(false);
  const toast = useToast();
  return (
    <View className="gap-4 pt-2">
      <TextField label="Name" placeholder="Who is it?" />
      <TextField label="Amount" value="12.50" keyboardType="decimal-pad" hint="In Moroccan dirhams" />
      <TextField label="Email" value="not an email" error="Enter a valid email address" />
      <View className="gap-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-4 w-2/3" />
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button label="Open sheet" variant="tonal" onPress={() => sheet.current?.present()} />
        <Button label="Open dialog" variant="tonal" onPress={() => setDialog(true)} />
        <Button label="Show toast" variant="tonal" onPress={() => toast('Expense deleted', { undo: () => {} })} />
      </View>
      <Sheet ref={sheet} title="Add friend">
        <TextField label="Name" placeholder="Their name" />
        <Button label="Add friend" block className="mt-4" onPress={() => sheet.current?.dismiss()} />
      </Sheet>
      <ConfirmDialog
        open={dialog}
        title="Delete this expense?"
        body="It moves to the trash, where you can restore it for 30 days."
        confirmLabel="Delete"
        danger
        onConfirm={() => setDialog(false)}
        onCancel={() => setDialog(false)}
      />
    </View>
  );
}
