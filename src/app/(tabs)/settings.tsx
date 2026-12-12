import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { ACCENTS, useSettings, type AccentPref, type ThemePref } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { ACCENT_SWATCH, radius, space } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { Field } from '@/ui/Field';
import { Check } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Screen, SectionLabel } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { CurrencyChips } from '@/features/rows';
import { AccountCard } from '@/features/Cloud';
import { isCloudConfigured } from '@/cloud/config';
import { useAuth } from '@/cloud/auth';
import { disablePush, enablePush, getPushPrefs, PUSH_PREFS, pushSupported, setPushPref, type PushPref } from '@/cloud/push';
import { toast } from '@/ui/Toast';

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm }}>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        {hint ? (
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.muted }} thumbColor="#fff" />
    </View>
  );
}

/** Push on this phone, and which shared changes to hear about (same prefs as the web app). */
function NotificationsCard() {
  const user = useAuth((a) => a.user);
  const enabled = useSettings((st) => st.pushEnabled);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<Record<PushPref, boolean> | null>(null);

  useEffect(() => {
    if (!enabled || !user) return;
    let live = true;
    getPushPrefs()
      .then((p) => {
        if (live) setPrefs(p);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [enabled, user]);

  if (!pushSupported() || !user) return null;

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) await enablePush();
      else await disablePush();
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const changePref = async (key: PushPref, on: boolean) => {
    if (!prefs) return;
    const before = prefs;
    setPrefs({ ...prefs, [key]: on });
    try {
      await setPushPref(key, on);
    } catch {
      setPrefs(before);
      toast('Couldn’t save that. Try again when you’re online.');
    }
  };

  return (
    <>
      <SectionLabel>Notifications</SectionLabel>
      <Card>
        <Toggle
          label="Notifications on this phone"
          hint={busy ? 'One moment…' : 'When someone changes a shared friend or group'}
          value={enabled}
          onChange={(on) => void toggle(on)}
        />
        {enabled && prefs
          ? PUSH_PREFS.map((p) => (
              <Toggle key={p.key} label={p.label} hint={p.hint} value={prefs[p.key]} onChange={(on) => void changePref(p.key, on)} />
            ))
          : null}
      </Card>
    </>
  );
}

export default function SettingsScreen() {
  const s = useSettings();
  const { c } = useTheme();
  return (
    <Screen title="Settings">
      {isCloudConfigured() ? <SectionLabel>Account</SectionLabel> : null}
      <AccountCard />
      <NotificationsCard />
      <SectionLabel>You</SectionLabel>
      <Card style={{ gap: space.md }}>
        <Field label="Your name" value={s.displayName} onChangeText={(t) => s.set({ displayName: t })} placeholder="You" />
        <Text variant="label" tone="muted">
          Main currency
        </Text>
        <CurrencyChips value={s.defaultCurrency} options={['MAD', 'EUR', 'USD', 'GBP']} onChange={(cur) => s.set({ defaultCurrency: cur })} />
      </Card>
      <SectionLabel>Look and feel</SectionLabel>
      <Card style={{ gap: space.md }}>
        <Segmented<ThemePref>
          label="Theme"
          value={s.theme}
          onChange={(theme) => s.set({ theme })}
          options={[
            { value: 'system', label: 'Auto' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
        <View accessibilityRole="radiogroup" accessibilityLabel="Accent colour" style={{ flexDirection: 'row', gap: space.md, flexWrap: 'wrap' }}>
          {ACCENTS.map((a) => {
            const on = s.accent === a.value;
            return (
              <PressableScale
                key={a.value}
                accessibilityRole="radio"
                accessibilityLabel={a.label}
                accessibilityState={{ selected: on }}
                onPress={() => s.set({ accent: a.value as AccentPref })}
                style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: ACCENT_SWATCH[a.value], alignItems: 'center', justifyContent: 'center', borderWidth: on ? 3 : 0, borderColor: c.fg }}
              >
                {on ? <Check size={18} color="#fff" strokeWidth={3} /> : null}
              </PressableScale>
            );
          })}
        </View>
        <Toggle label="Haptics" hint="Small taps when you press things" value={s.haptics} onChange={(haptics) => s.set({ haptics })} />
        <Toggle label="Reduce motion" hint="Fewer and shorter animations" value={s.reduceMotion} onChange={(reduceMotion) => s.set({ reduceMotion })} />
        <Toggle label="Round balances" hint="Show whole amounts" value={s.roundBalances} onChange={(roundBalances) => s.set({ roundBalances })} />
        {isCloudConfigured() ? <Toggle label="Sync automatically" hint="Send and fetch changes in the background" value={s.autoSync} onChange={(autoSync) => s.set({ autoSync })} /> : null}
      </Card>
      <Text variant="caption" tone="muted" center style={{ marginTop: space.lg }}>
        FairShare for Android · early build.
      </Text>
    </Screen>
  );
}
