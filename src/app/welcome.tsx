import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Check, CloudUpload, Users, WifiOff, type LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Text } from '@/ui/Text';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import { CurrencySelect } from '@/ui/CurrencySelect';
import { cn } from '@/ui/cn';
import { useSettings } from '@/features/settings/store';
import { seedDemo } from '@/data/dataio';
import { getCurrency } from '@/domain/currency';

const SLIDES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: WifiOff, title: 'Works offline', body: 'Track who owes what with no account and no network. Your data stays private on this phone.' },
  { icon: Users, title: 'Friends and group expenses', body: 'Log money between friends, and split trip or flat costs fairly, with several payers and flexible splits.' },
  { icon: CloudUpload, title: 'Sync and share when you’re ready', body: 'Sign in with Google to back up, use the web app too, and share friends or groups. It’s always optional.' },
];

/** First start: three short slides, then your name and currency, and a choice to start empty or with demo data. */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(settings.displayName === 'You' ? '' : settings.displayName);
  const [currency, setCurrency] = useState(settings.defaultCurrency);
  const [busy, setBusy] = useState(false);
  const last = step === SLIDES.length;

  const finish = async (demo: boolean) => {
    setBusy(true);
    const displayName = name.trim() || 'You';
    settings.set({ displayName, defaultCurrency: currency });
    if (demo) await seedDemo(displayName, currency);
    settings.set({ onboarded: true });
    router.replace('/');
  };

  return (
    <KeyboardAwareScrollView
      className="flex-1 bg-bg"
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }}
      keyboardShouldPersistTaps="handled"
      bottomOffset={24}
    >
      <View className="flex-1 justify-center">
        {!last ? (
          <Slide {...SLIDES[step]!} />
        ) : (
          <View className="items-center">
            <Badge icon={Check} />
            <Text variant="headline" className="text-center" accessibilityRole="header">
              You’re all set
            </Text>
            <Text tone="muted" className="mt-2 text-center">
              Tell us what to call you and the currency you use most. You can change both later in Settings.
            </Text>
            <View className="mt-6 w-full gap-4">
              <TextField testID="welcome-name" label="Your name" value={name} onChangeText={setName} placeholder="You" autoCapitalize="words" maxLength={40} />
              <View>
                <CurrencySelect testID="welcome-currency" label="Default currency" value={currency} onChange={setCurrency} />
                <Text variant="caption" tone="muted" className="mt-1">
                  {getCurrency(currency).name}
                </Text>
              </View>
            </View>
          </View>
        )}
      </View>

      <View className="mt-8 flex-row items-center justify-center gap-1.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[...SLIDES, null].map((_, i) => (
          <View key={i} className={cn('h-1.5 rounded-full', i === step ? 'w-5 bg-primary' : 'w-1.5 bg-border')} />
        ))}
      </View>

      {last ? (
        <View className="mt-6 gap-3">
          <Button testID="welcome-start" size="lg" block label="Start fresh" loading={busy} onPress={() => finish(false)} />
          <Button testID="welcome-demo" size="lg" variant="tonal" block label="Try it with demo data" disabled={busy} onPress={() => finish(true)} />
        </View>
      ) : (
        <View className="mt-6 flex-row gap-3">
          <Button variant="ghost" size="lg" label="Skip" className="flex-1" onPress={() => setStep(SLIDES.length)} />
          <Button testID="welcome-next" size="lg" label="Next" className="flex-1" onPress={() => setStep((s) => s + 1)} />
        </View>
      )}
    </KeyboardAwareScrollView>
  );
}

function Badge({ icon }: { icon: LucideIcon }) {
  return (
    <View className="mb-5 h-20 w-20 items-center justify-center rounded-[28px] bg-primary-soft">
      <Icon icon={icon} size={34} tone="primary" />
    </View>
  );
}

function Slide({ icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <View className="items-center">
      <Badge icon={icon} />
      <Text variant="headline" className="text-center" accessibilityRole="header">
        {title}
      </Text>
      <Text tone="muted" className="mt-2 text-center">
        {body}
      </Text>
    </View>
  );
}
