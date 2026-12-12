import { View } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarDays } from 'lucide-react-native';
import { format, parseISO } from 'date-fns';
import { humaneDate, todayISO, yesterdayISO } from '@/lib/dates';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Icon } from './Icon';
import { Chip } from './Controls';

/** Today, Yesterday, or any day from the Android calendar. */
export function DateField({ value, onChange, label = 'Date' }: { value: string; onChange: (iso: string) => void; label?: string }) {
  const today = todayISO();
  const yesterday = yesterdayISO();
  const pick = () =>
    DateTimePickerAndroid.open({
      value: parseISO(value),
      mode: 'date',
      maximumDate: new Date(2100, 0, 1),
      onChange: (e, d) => {
        if (e.type === 'set' && d) onChange(format(d, 'yyyy-MM-dd'));
      },
    });
  return (
    <View>
      <Text variant="label" tone="muted" className="mb-1.5">
        {label}
      </Text>
      <View className="flex-row flex-wrap items-center gap-2">
        <Chip label="Today" selected={value === today} onPress={() => onChange(today)} />
        <Chip label="Yesterday" selected={value === yesterday} onPress={() => onChange(yesterday)} />
        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel={`Pick a date, now ${humaneDate(value)}`} testID="date-pick" className="h-9 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3.5">
          <Icon icon={CalendarDays} size={16} tone={value !== today && value !== yesterday ? 'primary' : 'muted-fg'} />
          <Text variant="label" weight="semibold" tone={value !== today && value !== yesterday ? 'primary' : 'fg'}>
            {value !== today && value !== yesterday ? humaneDate(value) : 'Other day'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
