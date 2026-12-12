import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import Animated, { FadeIn, FadeInRight, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isCloudConfigured } from '@/cloud/config';
import { useAppData } from '@/data/useData';
import { AppLogo } from '@/features/AndroidApp';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Check, CloudUpload, Users, WifiOff } from '@/ui/Icon';
import { motion } from '@/ui/motion';
import { CurrencyField } from '@/ui/Pickers';
import { Text } from '@/ui/Text';

const SLIDES = [
  { Icon: WifiOff, title: 'Works offline', body: 'Track who owes what with no account and no network. Your data stays private on this phone.' },
  { Icon: Users, title: 'Friends and group expenses', body: 'Log money between friends, and split trip or flat costs fairly, with several payers and flexible splits.' },
  isCloudConfigured()
    ? { Icon: CloudUpload, title: 'Sync and share when you’re ready', body: 'Sign in with Google to back up, sync across your devices and share friends or groups. It’s always optional.' }
    : { Icon: CloudUpload, title: 'Back up when you’re ready', body: 'Export a backup any time from Settings.' },
];

/** A short first-run tour that ends by confirming the default currency. */
export function Onboarding() {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const data = useAppData();
  const { onboarded, defaultCurrency, set } = useSettings();
  const [step, setStep] = useState(0);
  const [currency, setCurrency] = useState(defaultCurrency);
  const path = usePathname();
  const hasData = data ? data.friends.length + data.groups.length > 0 : null;

  // A phone that already holds data isn't on its first run.
  useEffect(() => {
    if (!onboarded && hasData) set({ onboarded: true });
  }, [onboarded, hasData, set]);

  // Shared links and sign-in returns open straight to their page.
  const standalone = /^\/(s|join|auth)\//.test(path);
  if (onboarded || hasData !== false || standalone) return null;
  const last = step === SLIDES.length;
  const slide = SLIDES[step];

  return (
    <Animated.View
      exiting={FadeOut.duration(200)}
      accessibilityViewIsModal
      accessibilityLabel="Welcome to FairShare"
      style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, zIndex: 50, paddingTop: insets.top + space.xl, paddingBottom: Math.max(insets.bottom, space.lg) + space.md, paddingHorizontal: space.xl }]}
    >
      <View style={{ alignItems: 'center', gap: space.sm }}>
        <AppLogo size={56} />
        <Text variant="bodyStrong">FairShare</Text>
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Animated.View key={step} entering={motion(FadeInRight.springify().damping(18), reduceMotion)} style={{ alignItems: 'center', gap: space.md }}>
          <View style={{ width: 88, height: 88, borderRadius: 30, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.md }}>
            {slide ? <slide.Icon size={38} color={c.primary} /> : <Check size={38} color={c.primary} />}
          </View>
          <Text variant="title" center>
            {slide ? slide.title : 'You’re all set'}
          </Text>
          <Text tone="muted" center style={{ maxWidth: 320 }}>
            {slide ? slide.body : 'Confirm your default currency. You can change it any time in Settings.'}
          </Text>
          {last ? (
            <Animated.View entering={FadeIn.delay(120)} style={{ alignSelf: 'stretch', marginTop: space.lg }}>
              <CurrencyField label="Default currency" value={currency} onChange={setCurrency} hint="Detected from your phone" />
            </Animated.View>
          ) : null}
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: space.xl }} accessibilityLabel={`Step ${step + 1} of ${SLIDES.length + 1}`}>
        {[...SLIDES, null].map((_, i) => (
          <View key={i} style={{ height: 6, width: i === step ? 20 : 6, borderRadius: radius.pill, backgroundColor: i === step ? c.primary : c.border }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {!last ? (
          <View style={{ flex: 1 }}>
            <Button kind="ghost" size="lg" label="Skip" onPress={() => set({ onboarded: true })} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Button size="lg" label={last ? 'Get started' : 'Next'} onPress={() => (last ? set({ defaultCurrency: currency, onboarded: true }) : setStep(step + 1))} />
        </View>
      </View>
    </Animated.View>
  );
}
