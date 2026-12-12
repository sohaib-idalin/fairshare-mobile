import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { Button as UIButton } from '@/components/ui/button';
import { Card as UICard } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Download } from '@/ui/Icon';

/** The Android build that the APK workflow publishes next to the website. */
export const APK_URL = '/downloads/FairShare.apk';
const INFO_URL = '/downloads/latest.json';
const LOGO = require('../../assets/images/logo.png') as number;

export type ApkInfo = { version: string; build: number; sizeBytes: number; builtAt: string };

function isApkInfo(v: unknown): v is ApkInfo {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return typeof o.version === 'string' && typeof o.build === 'number' && typeof o.sizeBytes === 'number' && typeof o.builtAt === 'string';
}

/**
 * Details of the published APK. `undefined` while loading, `null` when there is
 * none yet (or off the web, where the app itself is running).
 */
export function useApkInfo(): ApkInfo | null | undefined {
  const [info, setInfo] = useState<ApkInfo | null | undefined>(Platform.OS === 'web' ? undefined : null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let live = true;
    fetch(INFO_URL, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: unknown) => {
        if (live) setInfo(isApkInfo(j) ? j : null);
      })
      // The site answers unknown paths with the app page, which isn't JSON.
      .catch(() => {
        if (live) setInfo(null);
      });
    return () => {
      live = false;
    };
  }, []);
  return info;
}

export function apkSummary(info: ApkInfo): string {
  const mb = (info.sizeBytes / 1_000_000).toFixed(0);
  const date = new Date(info.builtAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return `Version ${info.version} (build ${info.build}) · ${mb} MB · ${date}`;
}

export function AppLogo({ size = 48 }: { size?: number }) {
  return <Image source={LOGO} style={{ width: size, height: size, borderRadius: size * 0.227 }} accessibilityLabel="FairShare" />;
}

const STEPS = [
  'Download the file on your Android phone.',
  'Open it from your notifications or the Downloads folder. If Android asks, allow your browser to install apps.',
  'Tap Install, then open FairShare.',
];

/**
 * "Get the Android app": the full section for Settings, or a compact card for
 * the home screen that can be put away. Web only.
 */
export function AndroidAppCard({ compact }: { compact?: boolean }) {
  const { c } = useTheme();
  const info = useApkInfo();
  const { dismissed, set } = useSettings();
  if (Platform.OS !== 'web') return null;
  if (compact && (dismissed.androidApp || !info)) return null;
  const download = () => void Linking.openURL(APK_URL);
  const summary = info === undefined ? 'Checking for the latest version…' : info ? apkSummary(info) : 'The Android download isn’t ready yet. Check back soon.';
  return (
    <UICard className="gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <AppLogo size={compact ? 40 : 52} />
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-semibold">FairShare for Android</Text>
          <Text className="mt-0.5 text-[13px] leading-[18px] text-muted-fg">{summary}</Text>
        </View>
      </View>
      {!compact ? (
        <View className="gap-2">
          {STEPS.map((step, n) => (
            <View key={step} className="flex-row gap-2">
              <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-primary-soft">
                <Text className="text-xs font-bold text-primary">{String(n + 1)}</Text>
              </View>
              <Text className="flex-1 text-[13px] leading-[18px] text-muted-fg">{step}</Text>
            </View>
          ))}
          <Text className="text-[13px] leading-[18px] text-muted-fg">
            Data on this website stays here. To carry it over, sign in on both, or export a backup under Data and import it in the app.
          </Text>
        </View>
      ) : null}
      <View className="flex-row justify-end gap-2">
        {compact ? (
          <UIButton variant="ghost" size="sm" onPress={() => set({ dismissed: { ...dismissed, androidApp: true } })}>
            <Text>Not now</Text>
          </UIButton>
        ) : null}
        <UIButton size="sm" variant={compact ? 'tonal' : 'primary'} disabled={!info} onPress={download} accessibilityHint="Downloads the FairShare Android app">
          <Download size={16} color={compact ? c.primary : c.primaryFg} />
          <Text>Download APK</Text>
        </UIButton>
      </View>
    </UICard>
  );
}
