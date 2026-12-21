import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Switch } from '@/ui/Controls';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { addTransaction } from '@/data/repos';
import { formatMinor } from '@/domain/money';
import { getCurrency } from '@/domain/currency';
import { todayISO } from '@/lib/dates';
import { useSettings } from '@/features/settings/store';
import type { CurrencyMap } from '@/domain/balance';
import type { Friend } from '@/domain/types';
import { settleRowState, settleSeed } from './settle';
import { sfx } from '@/lib/sound';

/** Settle the direct balance with a friend, one row per currency. Opens on mount. */
export function SettleForm({ friend, directNet, onClose }: { friend: Friend; directNet: CurrencyMap; onClose: () => void }) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const haptics = useSettings((s) => s.haptics);
  const [seed] = useState(() => settleSeed(directNet));
  const [amounts, setAmounts] = useState(seed.amounts);
  const [included, setIncluded] = useState(seed.included);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sheet.current?.present();
  }, []);

  const rows = Object.entries(directNet)
    .filter(([, v]) => v !== 0)
    .map(([cur, net]) => ({ cur, net, ...settleRowState(amounts[cur] ?? '', cur, net) }));
  const chosen = rows.filter((r) => included[r.cur]);
  const canSave = chosen.length > 0 && chosen.every((r) => !r.error);

  const confirm = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      for (const r of chosen) {
        await addTransaction({
          friendId: friend.id,
          type: 'settlement',
          settlementPayer: r.net > 0 ? 'friend' : 'you',
          amountMinor: r.minor,
          currency: r.cur,
          occurredOn: todayISO(),
          note: 'Settlement',
        });
      }
      if (haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      sfx.success();
      toast(`All square with ${friend.name}`);
      sheet.current?.dismiss();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet ref={sheet} title={`Settle up with ${friend.name}`} onDismiss={onClose}>
      <View className="gap-3">
        <Text variant="label" tone="muted" weight="normal">
          This records a payment for your direct balance. Group balances settle inside each group.
        </Text>
        {rows.length === 0 ? (
          <Text tone="muted" className="py-6 text-center">
            Nothing to settle. You&apos;re all square.
          </Text>
        ) : null}
        {rows.map(({ cur, net, error, over }) => {
          const owed = formatMinor(Math.abs(net), cur, undefined, { signDisplay: 'never' });
          return (
            <View key={cur} className="gap-3 rounded-lg border border-border/50 p-3.5">
              <View className="flex-row items-center gap-3">
                <View className="flex-1">
                  <Text variant="title">{cur}</Text>
                  <Text variant="label" tone={net > 0 ? 'credit' : 'debt'} weight="normal">
                    {net > 0 ? `${friend.name} owes you ${owed}` : `You owe ${friend.name} ${owed}`}
                  </Text>
                </View>
                <Switch value={included[cur] ?? false} onChange={(v) => setIncluded((s) => ({ ...s, [cur]: v }))} label={`Include ${cur}`} />
              </View>
              {included[cur] ? (
                <TextField
                  inSheet
                  label={`Amount in ${getCurrency(cur).symbol ?? cur}`}
                  value={amounts[cur] ?? ''}
                  onChangeText={(t) => setAmounts((s) => ({ ...s, [cur]: t }))}
                  keyboardType="decimal-pad"
                  error={error}
                  {...(!error && over ? { hint: `That's more than the ${owed} owed, so the difference flips who owes whom.` } : {})}
                  testID={`settle-amount-${cur}`}
                />
              ) : null}
            </View>
          );
        })}
        <View className="flex-row gap-2 pt-1">
          <Button label="Cancel" variant="ghost" className="flex-1" onPress={() => sheet.current?.dismiss()} />
          <Button label="Record payment" className="flex-1" loading={saving} disabled={!canSave} onPress={() => void confirm()} testID="settle-save" />
        </View>
      </View>
    </Sheet>
  );
}
