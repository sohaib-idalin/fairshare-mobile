import { View } from 'react-native';
import { router } from 'expo-router';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { Segmented, SectionHeader } from '@/ui/Controls';
import { Button } from '@/ui/Button';
import { useToast } from '@/ui/Toast';
import { ACCENTS, useSettings, type ThemePref } from '@/features/settings/store';
import { seedDemo } from '@/data/dataio';
import { resetApp } from '@/data/reset';

export default function SettingsTab() {
  const s = useSettings();
  const toast = useToast();
  return (
    <View className="flex-1 bg-bg">
      <TopBar large title="Settings" />
      <Screen className="gap-2">
        <SectionHeader title="Appearance" />
        <Card className="gap-4 p-4">
          <View>
            <Text variant="label" tone="muted" className="mb-2">
              Theme
            </Text>
            <Segmented<ThemePref>
              value={s.theme}
              onChange={(theme) => s.set({ theme })}
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </View>
          <View>
            <Text variant="label" tone="muted" className="mb-2">
              Accent
            </Text>
            <Segmented value={s.accent} onChange={(accent) => s.set({ accent })} options={ACCENTS.slice(0, 4)} />
          </View>
        </Card>
        <SectionHeader title="Data" />
        <Card className="gap-3 p-4">
          <Button
            variant="tonal"
            label="Load demo data"
            onPress={async () => {
              await seedDemo(s.displayName, s.defaultCurrency);
              toast('Demo data added');
            }}
          />
          <Button
            variant="danger"
            label="Reset the app"
            onPress={async () => {
              await resetApp();
              useSettings.getState().reload();
              router.replace('/welcome');
            }}
          />
        </Card>
      </Screen>
    </View>
  );
}
