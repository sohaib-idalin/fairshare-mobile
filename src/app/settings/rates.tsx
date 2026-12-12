import { TextInput, View } from 'react-native';
import { usedCurrencies } from '@/data/select';
import { useAppData } from '@/data/useData';
import { getCurrency } from '@/domain/currency';
import { USD_PER_UNIT, isValidRate } from '@/domain/rates';
import { Note, Panel } from '@/features/settings/ui';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Empty } from '@/ui/Empty';
import { ArrowRightLeft } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Bundled-snapshot rate for 1 unit of `cur` in `defaultCur`, as a display string. */
function defaultRate(cur: string, defaultCur: string): string {
  const a = USD_PER_UNIT[cur];
  const b = USD_PER_UNIT[defaultCur];
  if (!a || !b) return '';
  const r = a / b;
  return r >= 1 ? r.toFixed(4).replace(/0+$/, '').replace(/\.$/, '') : r.toPrecision(4);
}

export default function RatesPage() {
  const { c } = useTheme();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const rates = useSettings((s) => s.rates);
  const data = useAppData();
  const foreign = data ? usedCurrencies(data).filter((cur) => cur !== defaultCurrency) : [];
  const set = (patch: Record<string, string>) => useSettings.getState().set({ rates: patch });

  return (
    <Screen title="Exchange rates" subtitle="Approximate, used only for ≈ totals" back>
      <Note>{`Original amounts are always exact and kept in their own currency. These rates only power the approximate converted totals. Set how many ${getCurrency(defaultCurrency).code} one unit of each currency is worth.`}</Note>
      {foreign.length === 0 ? (
        <Empty icon={<ArrowRightLeft size={28} color={c.primary} />} title="No other currencies in use" body={`Everything is in ${getCurrency(defaultCurrency).code}. Rates show up here once you add amounts in another currency.`} />
      ) : (
        <>
          <Panel>
            {foreign.map((cur, i) => (
              <View key={cur} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border }}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">1 {cur}</Text>
                  <Text variant="caption" tone="muted">
                    {getCurrency(cur).name}
                    {rates[cur] !== undefined ? ' · custom' : ''}
                  </Text>
                  {rates[cur] !== undefined && !isValidRate(rates[cur]) ? (
                    <Text variant="caption" tone="warn">
                      Not a valid rate, so the default is used
                    </Text>
                  ) : null}
                </View>
                <Text tone="muted">=</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, width: 140, borderWidth: 1, borderColor: c.border, borderRadius: radius.md, paddingHorizontal: space.sm, minHeight: 44 }}>
                  <TextInput
                    accessibilityLabel={`Rate for ${cur}`}
                    keyboardType="decimal-pad"
                    value={rates[cur] ?? defaultRate(cur, defaultCurrency)}
                    onChangeText={(t) => set({ ...rates, [cur]: t.replace(/,/g, '.').replace(/[^0-9.]/g, '') })}
                    style={{ flex: 1, textAlign: 'right', color: c.fg, fontSize: 16, fontVariant: ['tabular-nums'] }}
                  />
                  <Text variant="caption" tone="muted">
                    {defaultCurrency}
                  </Text>
                </View>
              </View>
            ))}
          </Panel>
          <Button
            label="Reset to defaults"
            kind="ghost"
            size="sm"
            onPress={() => {
              const next = { ...rates };
              for (const cur of foreign) delete next[cur];
              set(next);
            }}
          />
        </>
      )}
    </Screen>
  );
}
