import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { shareText } from '@/platform/shareText';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Send } from 'lucide-react-native';
import { Sheet } from '@/ui/Sheet';
import { Segmented } from '@/ui/Controls';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { logActivity } from '@/data/activity';
import { toDecimalString } from '@/domain/money';
import type { CurrencyMap } from '@/domain/balance';
import type { Friend } from '@/domain/types';

type Tone = 'friendly' | 'neutral';
const TEMPLATES: Record<Tone, string> = {
  friendly: 'Hi {name}! Just a friendly nudge about the {amount} {currency} between us. No rush, whenever works.',
  neutral: 'Hi {name}, a quick reminder about an outstanding balance of {amount} {currency}. Thanks!',
};

/** Fills a reminder template with the friend's name and the largest amount they owe. */
export function fillReminder(text: string, name: string, owed: { minor: number; currency: string } | null): string {
  return text
    .replaceAll('{name}', name)
    .replaceAll('{amount}', owed ? toDecimalString(owed.minor, owed.currency) : '')
    .replaceAll('{currency}', owed?.currency ?? '')
    .replaceAll('{link}', '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Write a reminder and hand it to Android's share sheet (WhatsApp, SMS, email). Nothing is sent by the app. */
export function ReminderForm({ friend, net, onClose }: { friend: Friend; net: CurrencyMap; onClose: () => void }) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const [tone, setTone] = useState<Tone>('friendly');
  const [text, setText] = useState(TEMPLATES.friendly);

  useEffect(() => {
    sheet.current?.present();
  }, []);

  const owed = useMemo(() => {
    let best: { currency: string; minor: number } | null = null;
    for (const [currency, minor] of Object.entries(net)) if (minor > 0 && (!best || minor > best.minor)) best = { currency, minor };
    return best;
  }, [net]);
  const message = fillReminder(text, friend.name, owed);

  const share = async () => {
    try {
      const res = await shareText(message);
      if (res === "dismissed") return;
      void logActivity({ kind: 'reminder.sent', title: `Reminder sent to ${friend.name}`, ...(owed ? { amountMinor: owed.minor, currency: owed.currency } : {}), link: `/friends/${friend.id}` });
      toast(res === 'copied' ? 'Reminder copied. Paste it into a message.' : 'Reminder shared');
      sheet.current?.dismiss();
    } catch {
      toast("The share sheet couldn't open.");
    }
  };

  return (
    <Sheet ref={sheet} title={`Remind ${friend.name}`} onDismiss={onClose}>
      <View className="gap-4">
        <Segmented
          value={tone}
          onChange={(t) => {
            setTone(t);
            setText(TEMPLATES[t]);
          }}
          options={[
            { value: 'friendly', label: 'Friendly' },
            { value: 'neutral', label: 'Neutral' },
          ]}
        />
        <TextField inSheet label="Message" hint="{name}, {amount} and {currency} are filled in for you." value={text} onChangeText={setText} multiline style={{ minHeight: 96, textAlignVertical: 'top' }} />
        <View>
          <Text variant="label" tone="muted" className="mb-1.5">
            Preview
          </Text>
          <View className="rounded-md border border-border bg-muted/40 p-3">
            <Text variant="body">{message}</Text>
          </View>
        </View>
        <Text variant="caption" tone="muted">
          You pick the app to send it with. Nothing is sent from a server.
        </Text>
        <Button label="Share reminder" icon={Send} onPress={() => void share()} block testID="reminder-share" />
      </View>
    </Sheet>
  );
}
