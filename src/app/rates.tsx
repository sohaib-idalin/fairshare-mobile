import { TextInput, View } from 'react-native';
import { ArrowRightLeft } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { ListGroup } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/Controls';
import { useTheme } from '@/ui/theme/ThemeProvider';
import { useSettings } from '@/features/settings/store';
import { useAppData } from '@/data/useData';
import { usedCurrencies } from '@/data/select';
import { getCurrency } from '@/domain/currency';
import { USD_PER_UNIT } from '@/domain/rates';

/** The bundled rate for 1 unit of `cur` in `base`, as text for the field. */
function defaultRate(cur: string, base: string): string {
  const a = USD_PER_UNIT[cur];
  const b = USD_PER_UNIT[base];
  if (!a || !b) return '';
  const r = a / b;
  return r >= 1 ? r.toFixed(4).replace(/0+$/, '').replace(/\.$/, '') : r.toPrecision(4);
}

/** Only digits and one decimal point; a comma typed on a French keyboard becomes a point. */
function cleanRate(text: string): string {
  const t = text.replace(',', '.').replace(/[^0-9.]/g, '');
  const [whole, ...rest] = t.split('.');
  return rest.length ? `${whole}.${rest.join('')}` : (whole ?? '');
}

export default function RatesScreen() {
  const s = useSettings();
  const data = useAppData();
  const { c } = useTheme();
  const base = s.defaultCurrency;
  const foreign = usedCurrencies(data).filter((x) => x !== base).sort();
  const custom = foreign.some((x) => s.rates[x] !== undefined);
  return (
    <View className="flex-1 bg-bg" testID="rates-screen">
      <TopBar back title="Exchange rates" subtitle="Used only for rough totals" />
      <Screen className="px-5 pt-2" bottomSpace={32} followFocus>
        <Text variant="label" weight="normal" tone="muted" className="mb-4">
          Amounts are always kept exactly, in their own currency. These rates only turn them into rough totals in {base}. Set how much {base} one unit of each currency is worth.
        </Text>
        {foreign.length === 0 ? (
          <EmptyState
            icon={ArrowRightLeft}
            title="No other currencies yet"
            body={`Everything is in ${base}. Rates show up here once you add an amount in another currency.`}
          />
        ) : (
          <>
            <ListGroup>
              {foreign.map((cur) => {
                const own = s.rates[cur] !== undefined;
                return (
                  <View key={cur} className="min-h-16 flex-row items-center gap-3 px-4 py-2.5">
                    <View className="min-w-0 flex-1">
                      <Text weight="medium">1 {cur}</Text>
                      <Text variant="caption" tone={own ? 'primary' : 'muted'} numberOfLines={1}>
                        {own ? 'Your rate' : getCurrency(cur).name}
                      </Text>
                    </View>
                    <View className="min-h-12 w-36 flex-row items-center gap-1.5 rounded-md border border-border bg-input px-3">
                      <TextInput
                        value={s.rates[cur] ?? defaultRate(cur, base)}
                        onChangeText={(t) => s.set({ rates: { ...s.rates, [cur]: cleanRate(t) } })}
                        keyboardType="decimal-pad"
                        accessibilityLabel={`${base} for 1 ${cur}`}
                        testID={`rate-${cur}`}
                        selectionColor={c('primary')}
                        className="flex-1 text-right text-body text-fg"
                        style={{ fontVariant: ['tabular-nums'] }}
                      />
                      <Text variant="caption" tone="muted" weight="medium">
                        {base}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </ListGroup>
            {custom ? (
              <Button
                variant="ghost"
                size="sm"
                className="mt-3"
                label="Use the built-in rates"
                testID="rates-reset"
                onPress={() => {
                  const next = { ...s.rates };
                  for (const x of foreign) delete next[x];
                  s.set({ rates: next });
                }}
              />
            ) : null}
          </>
        )}
      </Screen>
    </View>
  );
}
