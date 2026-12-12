import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Share, View } from 'react-native';
import { isCloudConfigured } from '@/cloud/config';
import { pushSupported } from '@/cloud/push';
import { clearFriends, clearGroups, downloadExport, exportAll, importBundle, parseBundle, previewImport, removeDemo, seedDemo, type ExportBundle, type ImportPreview } from '@/data/dataio';
import { deleteCustomCategory } from '@/data/extras';
import { resetApp } from '@/data/reset';
import { trashCount } from '@/data/select';
import { useAppData } from '@/data/useData';
import { formatMinor } from '@/domain/money';
import { AndroidAppCard } from '@/features/AndroidApp';
import { AccountCard } from '@/features/Cloud';
import { TypeToConfirm } from '@/features/group/GroupSettingsTab';
import { errorText, Line, NavRow, Panel, SwitchLine } from '@/features/settings/ui';
import { pickTextFile } from '@/platform/dataFiles';
import { ACCENTS, NUMBER_FORMATS, resolveNumberFormat, useSettings, type AccentPref, type NumberFormatPref, type ThemePref } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { ACCENT_SWATCH, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { confirm } from '@/ui/confirm';
import { Field } from '@/ui/Field';
import { useCategories } from '@/ui/hooks';
import {
  ArrowRightLeft,
  Bell,
  BellRing,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Download,
  Hash,
  HelpCircle,
  Languages,
  Lock,
  MessageSquare,
  Moon,
  Palette,
  Scale,
  ShieldCheck,
  Sparkles,
  Eraser,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  User,
  Vibrate,
  Zap,
  Rows3,
  Volume2,
} from '@/ui/Icon';
import { sfx } from '@/ui/sound';
import { CurrencyField } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { IconButton, Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

const VERSION = Constants.expoConfig?.version ?? '1.0.0';

const LICENSES = [
  ['React and React Native', 'MIT'],
  ['Expo and Expo Router', 'MIT'],
  ['Reanimated and Gesture Handler', 'MIT'],
  ['Zustand', 'MIT'],
  ['big.js', 'MIT'],
  ['fflate', 'MIT'],
  ['qrcode', 'MIT'],
  ['Lucide icons', 'ISC'],
  ['Supabase JS', 'MIT'],
];

function AboutItem({ icon: Icon, title, children, first }: { icon: typeof Lock; title: string; children: ReactNode; first?: boolean }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      {first ? null : <View style={{ height: 1, backgroundColor: c.border, marginLeft: space.md }} />}
      <PressableScale onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 56 }}>
        <Icon size={20} color={c.mutedFg} />
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {title}
        </Text>
        {open ? <ChevronUp size={18} color={c.mutedFg} /> : <ChevronDown size={18} color={c.mutedFg} />}
      </PressableScale>
      {open ? <View style={{ paddingHorizontal: space.md, paddingBottom: space.md, gap: space.sm }}>{children}</View> : null}
    </>
  );
}

function P({ children }: { children: ReactNode }) {
  return (
    <Text variant="caption" tone="muted">
      {children}
    </Text>
  );
}

function CustomCategories() {
  const { c } = useTheme();
  const data = useAppData();
  const customs = useCategories().filter((x) => x.custom);
  const usage = (key: string) => (data ? data.expenses.filter((e) => !e.deletedAt && e.category === key).length + data.transactions.filter((t) => !t.deletedAt && t.category === key).length : 0);
  const remove = async (key: string, label: string) => {
    const uses = usage(key);
    const ok = await confirm({
      title: `Delete “${label}”?`,
      message: uses > 0 ? `${uses} ${uses === 1 ? 'entry uses' : 'entries use'} this category. They keep their data but show as Other from now on.` : 'Nothing uses this category, so removing it changes no records.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (ok) await deleteCustomCategory(key);
  };
  if (customs.length === 0) return <Line first icon={Tag} label="No custom categories yet" hint="Add one from the category picker on any expense or transaction." />;
  return (
    <>
      {customs.map((x, i) => (
        <Line key={x.key} first={i === 0} icon={Tag} label={x.label} hint={`${usage(x.key)} uses`}>
          <IconButton label={`Delete ${x.label}`} onPress={() => void remove(x.key, x.label)}>
            <Trash2 size={18} color={c.debt} />
          </IconButton>
        </Line>
      ))}
    </>
  );
}

async function sendFeedback() {
  const body = `\n\n---\nFairShare ${VERSION} · ${Platform.OS} ${String(Platform.Version)}`;
  try {
    await Share.share({ title: 'FairShare feedback', message: body });
  } catch {
    // Dismissed.
  }
}

export default function SettingsScreen() {
  const s = useSettings();
  const { c } = useTheme();
  const data = useAppData();
  const cloud = isCloudConfigured();
  const [pending, setPending] = useState<{ bundle: ExportBundle; preview: ImportPreview } | null>(null);
  const [resetting, setResetting] = useState(false);
  const hasGroups = data ? data.groups.some((g) => !g.deletedAt) : false;
  const hasFriends = data ? data.friends.some((f) => !f.deletedAt) : false;
  const trashN = data ? trashCount(data) : 0;
  const hasDemo = !!data && !!s.demo && (data.groups.some((g) => !g.deletedAt && s.demo!.groups.includes(g.id)) || data.friends.some((f) => !f.deletedAt && s.demo!.friends.includes(f.id)));

  const doExport = async () => {
    try {
      await downloadExport(await exportAll());
      toast('Backup exported');
    } catch (e) {
      toast(errorText(e));
    }
  };
  const doImportPick = async () => {
    try {
      const text = await pickTextFile();
      if (text === null) return;
      const bundle = parseBundle(text);
      setPending({ bundle, preview: await previewImport(bundle) });
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : 'Couldn’t read that file.');
    }
  };
  const runImport = async (mode: 'merge' | 'replace') => {
    if (!pending) return;
    if (mode === 'replace' && !(await confirm({ title: 'Replace all your data?', message: 'Everything on this phone is replaced by the file. This can’t be undone.', confirmLabel: 'Replace all', destructive: true }))) return;
    try {
      const { renamed } = await importBundle(pending.bundle, mode);
      setPending(null);
      const base = mode === 'merge' ? 'Backup merged' : 'Data replaced';
      toast(renamed > 0 ? `${base} · ${renamed} renamed to avoid duplicate names` : base);
    } catch (e) {
      toast(errorText(e));
    }
  };
  const doRemoveDemo = async () => {
    const ids = useSettings.getState().demo;
    if (!ids) return;
    if (!(await confirm({ title: 'Remove demo data?', message: 'The demo friends, the trip and their expenses go to Trash. Anything you added yourself stays.', confirmLabel: 'Remove' }))) return;
    try {
      const { kept } = await removeDemo(ids);
      useSettings.getState().set({ demo: null });
      toast(kept ? `Demo removed · ${kept} kept because your own groups use them` : 'Demo removed');
    } catch (e) {
      toast(errorText(e));
    }
  };
  const doClear = async (what: 'friends' | 'groups') => {
    const ok = await confirm({ title: what === 'friends' ? 'Clear all friends?' : 'Clear all groups?', message: 'This permanently removes the data from this phone. Export a backup first if you’re not sure.', confirmLabel: 'Clear', destructive: true });
    if (!ok) return;
    if (what === 'friends') await clearFriends();
    else await clearGroups();
    toast('Cleared');
  };

  return (
    <Screen title="Settings">
      {cloud ? (
        <>
        <Panel title="Account" bare>
          <AccountCard />
        </Panel>
        <Panel>
          <NavRow first icon={Zap} label="Account and sync" hint="Sync status, this phone’s name, safety copies" onPress={() => router.push('/settings/account')} />
          <NavRow icon={CloudUpload} label="Backup and restore" hint="Copies of your data in your account" onPress={() => router.push('/settings/backups')} />
          <NavRow icon={BellRing} label="Notifications" hint={pushSupported() ? 'When others change shared groups or friends' : 'Available in the Android app'} onPress={() => router.push('/settings/notifications')} />
          <NavRow icon={Lock} label="Privacy" hint="Public links you’ve made" onPress={() => router.push('/settings/privacy')} />
        </Panel>
        </>
      ) : (
        <Panel>
          <Line first icon={ShieldCheck} label="You’re using FairShare offline" hint="Everything is stored privately on this phone. Export under Data is your backup." />
        </Panel>
      )}

      {Platform.OS === 'web' ? (
        <Panel title="Android app" bare>
          <AndroidAppCard />
        </Panel>
      ) : null}

      <Panel title="Appearance">
        <Line first icon={Moon} label="Theme" hint="Auto follows your phone" stack>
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
        </Line>
        <Line icon={Palette} label="Accent colour" hint="Buttons, highlights and the active tab" stack>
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
        </Line>
        <Line icon={Rows3} label="List density" hint="Compact fits more rows on screen" stack>
          <Segmented
            label="List density"
            value={s.density}
            onChange={(density) => s.set({ density })}
            options={[
              { value: 'comfortable', label: 'Comfortable' },
              { value: 'compact', label: 'Compact' },
            ]}
          />
        </Line>
        <SwitchLine icon={Vibrate} label="Haptics" hint="Small taps when you press things" value={s.haptics} onChange={(haptics) => s.set({ haptics })} />
        <SwitchLine
          icon={Volume2}
          label="Sounds"
          hint="Soft tones when you save or settle up. Quiet on silent."
          value={s.sounds}
          onChange={(sounds) => {
            s.set({ sounds });
            if (sounds) sfx.tap();
          }}
        />
        <SwitchLine icon={Sparkles} label="Reduce motion" hint="Fewer and shorter animations" value={s.reduceMotion} onChange={(reduceMotion) => s.set({ reduceMotion })} />
      </Panel>

      <Panel title="Preferences">
        <Line first icon={User} label="Your name" hint="Shown as “You” across the app" stack>
          <Field label="Your name" value={s.displayName} onChangeText={(t) => s.set({ displayName: t })} placeholder="You" />
        </Line>
        <Line icon={Hash} label="Default currency" hint="Used for new friends and groups" stack>
          <CurrencyField label="Default currency" value={s.defaultCurrency} onChange={(cur) => s.set({ defaultCurrency: cur })} />
        </Line>
        <Line icon={Languages} label="Number and currency format" hint={`Looks like ${formatMinor(123456, s.defaultCurrency, resolveNumberFormat(s.numberFormat) ?? undefined)}`} stack>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {NUMBER_FORMATS.map((f) => (
              <Chip key={f.value} label={f.label} active={s.numberFormat === f.value} onPress={() => s.set({ numberFormat: f.value as NumberFormatPref })} />
            ))}
          </View>
        </Line>
        <SwitchLine icon={Hash} label="Round balances" hint="Hide minor units in balance displays" value={s.roundBalances} onChange={(roundBalances) => s.set({ roundBalances })} />
        <Line icon={CalendarDays} label="Week starts on" hint="Used when grouping by week" stack>
          <Segmented<'1' | '6' | '0'>
            label="Week starts on"
            value={String(s.weekStart) as '1' | '6' | '0'}
            onChange={(v) => s.set({ weekStart: Number(v) as 0 | 1 | 6 })}
            options={[
              { value: '1', label: 'Mon' },
              { value: '6', label: 'Sat' },
              { value: '0', label: 'Sun' },
            ]}
          />
        </Line>
        <SwitchLine icon={ArrowRightLeft} label="Show converted totals" hint="Approximate totals in your default currency" value={s.convertTotals} onChange={(convertTotals) => s.set({ convertTotals })} />
        <NavRow icon={ArrowRightLeft} label="Exchange rates" hint="Rates used for converted totals" onPress={() => router.push('/settings/rates')} />
        <SwitchLine icon={TrendingUp} label="This month insights" hint="A spend summary on Home" value={s.showInsights} onChange={(showInsights) => s.set({ showInsights })} />
        <SwitchLine icon={Bell} label="Needs attention" hint="Reminders at the top of Home" value={s.showNeedsAttention} onChange={(showNeedsAttention) => s.set({ showNeedsAttention })} />
        {cloud ? <SwitchLine icon={Zap} label="Sync automatically" hint="Send and fetch changes in the background" value={s.autoSync} onChange={(autoSync) => s.set({ autoSync })} /> : null}
      </Panel>

      <Panel title="Categories">
        <CustomCategories />
      </Panel>

      <Panel title="Data">
        <Line first icon={Download} label="Export all data" hint="Save a JSON backup file">
          <Button label="Export" size="sm" kind="tonal" onPress={() => void doExport()} />
        </Line>
        <Line icon={Upload} label="Import data" hint="Merge or replace from a JSON backup">
          <Button label="Import" size="sm" kind="tonal" onPress={() => void doImportPick()} />
        </Line>
        <Line icon={Sparkles} label="Add demo data" hint="A sample friend and trip to explore">
          <Button
            label="Add demo"
            size="sm"
            kind="tonal"
            onPress={() =>
              void seedDemo(s.displayName || 'You', s.defaultCurrency)
                .then((ids) => {
                  const prev = useSettings.getState().demo;
                  useSettings.getState().set({ demo: { friends: [...(prev?.friends ?? []), ...ids.friends], groups: [...(prev?.groups ?? []), ...ids.groups] } });
                  toast('Demo data added');
                })
                .catch((e: unknown) => toast(errorText(e)))
            }
          />
        </Line>
        {hasDemo ? (
          <Line icon={Eraser} label="Remove demo data" hint="Deletes only what the demo added">
            <Button label="Remove" size="sm" kind="tonal" onPress={() => void doRemoveDemo()} />
          </Line>
        ) : null}
        <NavRow icon={Trash2} label="Trash" hint="Restore deleted items, kept 90 days" onPress={() => router.push('/settings/trash')} right={trashN > 0 ? <Text variant="caption" tone="muted">{String(trashN)}</Text> : undefined} />
      </Panel>

      <Panel title="Danger zone" danger>
        {hasGroups ? (
          <Line first icon={Trash2} label="Clear groups" hint="Removes all groups and expenses">
            <Button label="Clear" size="sm" kind="danger" onPress={() => void doClear('groups')} />
          </Line>
        ) : null}
        {hasFriends ? (
          <Line first={!hasGroups} icon={Trash2} label="Clear friends" hint={hasGroups ? 'Clear groups first (members are friends)' : 'Removes all friends and direct transactions'}>
            <Button label="Clear" size="sm" kind="danger" disabled={hasGroups} onPress={() => void doClear('friends')} />
          </Line>
        ) : null}
        <Line first={!hasGroups && !hasFriends} icon={Trash2} label="Reset app" hint="Erases all data and restores every setting to its default" danger>
          <Button label="Reset" size="sm" kind="danger" onPress={() => setResetting(true)} />
        </Line>
      </Panel>

      <Panel title="About">
        <Line first icon={ShieldCheck} label={`FairShare ${VERSION}`} hint={cloud ? 'Your data stays on this phone unless you sign in to sync it.' : 'Your data never leaves this phone.'} />
        <AboutItem icon={HelpCircle} title="How FairShare works">
          <P>Everything starts Local: stored only on this phone, with no account and no network. Every feature for tracking and splitting works offline.</P>
          {cloud ? (
            <P>
              Two more tiers are there when you want them. Private-cloud copies your own friends and groups to your account, so they survive a lost phone and sync across your devices. Shared lets real people join a friend pair or group with live sync. Both are opt-in, per friend and per group, and you sign in with Google only to use them.
            </P>
          ) : null}
          <P>Export all data and cloud backups are your safety copies. Keep one somewhere safe.</P>
        </AboutItem>
        <AboutItem icon={Lock} title="Privacy">
          <P>No analytics, no trackers and no advertising. Local friends and groups live only on this phone, including receipt photos.</P>
          {cloud ? <P>If you sign in, what you choose to sync, and cloud backups, are stored in FairShare’s Supabase database. Access rules let only you, and the people you share a friend or group with, read it. Notifications go through Firebase Cloud Messaging.</P> : null}
          <P>Uninstalling the app deletes local data. Local data is protected by your phone’s lock, not by extra encryption.</P>
        </AboutItem>
        <AboutItem icon={Scale} title="Open-source licenses">
          {LICENSES.map(([name, lic]) => (
            <P key={name}>{`${name} · ${lic}`}</P>
          ))}
        </AboutItem>
        <NavRow icon={MessageSquare} label="Send feedback" hint="Opens your share sheet" onPress={() => void sendFeedback()} />
      </Panel>

      <Sheet
        visible={pending !== null}
        onClose={() => setPending(null)}
        title="Import backup"
        footer={
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Merge" kind="tonal" onPress={() => void runImport('merge')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Replace all" kind="danger" onPress={() => void runImport('replace')} />
            </View>
          </View>
        }
      >
        {pending ? (
          <View style={{ gap: space.md }}>
            <Text tone="muted">This backup contains:</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {(
                [
                  ['Friends', pending.preview.friends],
                  ['Transactions', pending.preview.transactions],
                  ['Groups', pending.preview.groups],
                  ['Expenses', pending.preview.expenses],
                ] as const
              ).map(([label, n]) => (
                <View key={label} style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: c.muted, borderRadius: radius.md, padding: space.sm }}>
                  <Text variant="title">{String(n)}</Text>
                  <Text variant="caption" tone="muted">
                    {label}
                  </Text>
                </View>
              ))}
            </View>
            {pending.preview.conflicts > 0 ? (
              <Text variant="caption" tone="warn">
                {`${pending.preview.conflicts} ${pending.preview.conflicts === 1 ? 'item already exists' : 'items already exist'}. Merge keeps the newest; Replace overwrites everything.`}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Sheet>
      <TypeToConfirm
        visible={resetting}
        onClose={() => setResetting(false)}
        title="Reset FairShare?"
        message="This returns FairShare to a brand-new install: every friend, group, expense and receipt is deleted, you’re signed out, and your settings go back to their defaults. Export a backup first if you’re not sure."
        word="DELETE"
        confirmLabel="Reset app"
        onConfirm={async () => {
          await resetApp();
          setResetting(false);
          router.replace('/');
        }}
      />
    </Screen>
  );
}
