import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Download } from '@/ui/Icon';
import { Text } from '@/ui/Text';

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
  return (
    <Card style={{ padding: space.md, gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <AppLogo size={compact ? 44 : 52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">FairShare for Android</Text>
          <Text variant="caption" tone="muted">
            {info === undefined ? 'Checking for the latest version…' : info ? apkSummary(info) : 'The Android download isn’t ready yet. Check back soon.'}
          </Text>
        </View>
      </View>
      {!compact ? (
        <View style={{ gap: space.sm }}>
          {STEPS.map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', gap: space.sm }}>
              <View style={{ width: 22, height: 22, borderRadius: radius.pill, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="caption" style={{ color: c.primary, fontWeight: '700' }}>
                  {String(i + 1)}
                </Text>
              </View>
              <Text variant="caption" tone="muted" style={{ flex: 1 }}>
                {s}
              </Text>
            </View>
          ))}
          <Text variant="caption" tone="muted">
            Data on this website stays here. To carry it over, sign in on both, or export a backup under Data and import it in the app.
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {compact ? (
          <View style={{ flex: 1 }}>
            <Button kind="ghost" label="Not now" onPress={() => set({ dismissed: { ...dismissed, androidApp: true } })} />
          </View>
        ) : null}
        <View style={{ flex: compact ? 1 : undefined }}>
          <Button label="Download APK" icon={<Download size={18} color={c.primaryFg} />} disabled={!info} onPress={download} accessibilityHint="Downloads the FairShare Android app" />
        </View>
      </View>
    </Card>
  );
}
