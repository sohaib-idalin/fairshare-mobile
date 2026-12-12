import { View } from 'react-native';
import type { ListFilter, ListSort } from '@/state/settings';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { Chip } from '@/ui/Chip';
import { ArrowUpDown } from '@/ui/Icon';
import { SearchBox } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

const SORT_LABEL: Record<ListSort, string> = { balance: 'Balance', name: 'Name', recent: 'Recent' };
const NEXT: Record<ListSort, ListSort> = { balance: 'name', name: 'recent', recent: 'balance' };

/** Search, then Show chips with the sort order on the right (tap to change it). */
export function ListControls({ query, onQuery, placeholder, filter, onFilter, sort, onSort }: { query: string; onQuery: (q: string) => void; placeholder: string; filter: ListFilter; onFilter: (f: ListFilter) => void; sort: ListSort; onSort: (s: ListSort) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      <SearchBox value={query} onChangeText={onQuery} placeholder={placeholder} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <View style={{ flexDirection: 'row', flex: 1, gap: space.xs, flexWrap: 'wrap' }}>
          <Chip label="All" active={filter === 'all'} onPress={() => onFilter('all')} />
          <Chip label="Owes me" active={filter === 'owesMe'} onPress={() => onFilter('owesMe')} />
          <Chip label="I owe" active={filter === 'iOwe'} onPress={() => onFilter('iOwe')} />
        </View>
        <PressableScale
          onPress={() => onSort(NEXT[sort])}
          accessibilityLabel={`Sorted by ${SORT_LABEL[sort].toLowerCase()}. Tap to sort by ${SORT_LABEL[NEXT[sort]].toLowerCase()}.`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 8 }}
        >
          <ArrowUpDown size={15} color={c.mutedFg} />
          <Text variant="label" tone="muted">
            {SORT_LABEL[sort]}
          </Text>
        </PressableScale>
      </View>
    </View>
  );
}
