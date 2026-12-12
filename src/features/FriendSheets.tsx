import { useState } from 'react';
import { View } from 'react-native';
import { addTransaction } from '@/data/repos';
import type { CurrencyMap } from '@/domain/balance';
import { evaluateToMinor, tryEvaluate } from '@/domain/calculator';
import { formatMinor, isAmountInRange, toDecimalString, parseAmount } from '@/domain/money';
import type { Friend } from '@/domain/types';
import { todayISO } from '@/shared/lib/dates';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { AmountField } from '@/ui/Field';
import { haptic } from '@/ui/haptics';
import { toast } from '@/ui/Toast';
import { sfx } from '@/ui/sound';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';


/** Read an amount box (plain number or a sum) into minor units, or say what's wrong. */
export function readAmount(text: string, currency: string): { minor: number; error?: string } {
  if (!text.trim()) return { minor: 0, error: 'Enter an amount' };
  const r = tryEvaluate(text);
  if (!r.ok) return { minor: 0, error: r.error === 'negative' ? 'The amount can’t be below zero' : 'Enter a number, like 12.50' };
  const minor = evaluateToMinor(text, currency);
  if (minor <= 0) return { minor: 0, error: 'Enter an amount above zero' };
  if (!isAmountInRange(minor)) return { minor: 0, error: 'That amount is too large' };
  return { minor };
}

export function SettleSheet({ visible, onClose, friend, directNet, onSettled }: { visible: boolean; onClose: () => void; friend: Friend; directNet: CurrencyMap; onSettled: () => void }) {
  const entries = Object.entries(directNet).filter(([, v]) => v !== 0);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // Start from the balance as it is now, every time the sheet opens.
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) setAmounts(Object.fromEntries(entries.map(([cur, v]) => [cur, toDecimalString(Math.abs(v), cur)])));
  }

  const rows = entries.map(([cur, net]) => {
    let minor = 0;
    let error: string | undefined;
    try {
      minor = parseAmount(amounts[cur] ?? '', cur);
      if (minor <= 0) error = 'Enter an amount above zero';
    } catch {
      error = 'Enter a number, like 12.50';
    }
    return { cur, net, minor, error };
  });

  const save = async () => {
    if (rows.some((r) => r.error) || rows.length === 0) return;
    setBusy(true);
    try {
      for (const r of rows) {
        await addTransaction({ friendId: friend.id, type: 'settlement', settlementPayer: r.net > 0 ? 'friend' : 'you', amountMinor: r.minor, currency: r.cur, occurredOn: todayISO(), note: 'Settlement' });
      }
    } catch {
      haptic.warn();
      toast('Couldn’t record the payment. Please try again.');
      return;
    } finally {
      setBusy(false);
    }
    haptic.success();
    sfx.success();
    onClose();
    onSettled();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`Settle up with ${friend.name}`} footer={<Button label="Record payment" onPress={save} busy={busy} size="lg" disabled={rows.length === 0} />}>
      {rows.length === 0 ? <Text tone="muted">You and {friend.name} are already square.</Text> : null}
      {rows.map((r) => (
        <View key={r.cur} style={{ gap: space.xs }}>
          <Text tone="muted">{r.net > 0 ? `${friend.name} pays you` : `You pay ${friend.name}`}</Text>
          <AmountField label={`Amount in ${r.cur}`} currency={r.cur} value={amounts[r.cur] ?? ''} onChangeText={(t) => setAmounts((a) => ({ ...a, [r.cur]: t }))} error={r.error} />
          {r.minor > Math.abs(r.net) && !r.error ? (
            <Text variant="caption" tone="warn">
              That’s more than the {formatMinor(Math.abs(r.net), r.cur)} balance, so it will flip who owes whom.
            </Text>
          ) : null}
        </View>
      ))}
    </Sheet>
  );
}
