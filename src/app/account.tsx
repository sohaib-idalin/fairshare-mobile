import { useEffect, useState } from 'react';
import { Image, Share, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Cloud, CloudOff, CloudUpload, Link2, LogOut, RefreshCw, RotateCcw, ShieldCheck, Smartphone, TriangleAlert } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { Icon } from '@/ui/Icon';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Segmented, Switch } from '@/ui/Controls';
import { TextField } from '@/ui/TextField';
import { ConfirmDialog } from '@/ui/Dialog';
import { useToast } from '@/ui/Toast';
import { NavRow, Row, Section } from '@/ui/SettingsRows';
import { useSettings } from '@/features/settings/store';
import { useLiveRead } from '@/data/useData';
import { db } from '@/data/db';
import { relativeTime } from '@/lib/dates';
import { isCloudConfigured } from '@/cloud/config';
import { initAuth, signInWithGoogle, signOut, useAuth } from '@/cloud/auth';
import { defaultDeviceName } from '@/cloud/device';
import { discardFailedChange, restartSync, syncNow, useSync, type SyncState } from '@/sync/controller';
import { keepEverythingLocal, removeSyncedData } from '@/sync/tiers';
import { errorText } from '@/features/cloud/errors';

const STATE_LABEL: Record<SyncState, string> = {
  off: 'Not syncing',
  idle: 'Up to date',
  syncing: 'Syncing…',
  offline: 'Offline. Changes are kept here and sync later',
  error: 'Some changes need attention',
};

const ENTITY_LABEL: Record<string, string> = {
  private_friend: 'Friend',
  pair: 'Shared friend',
  private_txn: 'Friend entry',
  pair_txn: 'Shared friend entry',
  group: 'Group',
  member: 'Group member',
  expense: 'Expense',
  comment: 'Comment',
};

export default function AccountScreen() {
  const auth = useAuth();
  const sync = useSync();
  const s = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [removeData, setRemoveData] = useState<'keep' | 'remove'>('keep');
  const failed = useLiveRead(() => db.outbox.where('status').equals('failed').allSync(), ['outbox'], 'failed');
  const safety = useLiveRead(() => [...db.safetyExports.allSync()].sort((a, b) => b.createdAt - a.createdAt), ['safetyExports'], 'safety');

  // A phone that never signed in hasn't started the cloud client yet.
  useEffect(() => {
    if (isCloudConfigured()) void initAuth();
  }, []);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const user = auth.user;
  return (
    <View className="flex-1 bg-bg" testID="account-screen">
      <TopBar back title="Account and sync" />
      <Screen className="px-5 pt-2" bottomSpace={32} followFocus>
        {!isCloudConfigured() ? (
          <Callout icon={CloudOff} title="No account in this copy" body="This build of FairShare runs without a cloud account. Everything stays on this phone." />
        ) : !user ? (
          <View className="rounded-lg bg-primary-soft/40 p-5" testID="signin-card">
            <View className="flex-row items-start gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-full bg-primary">
                <Icon icon={Cloud} size={20} tone="primary-fg" />
              </View>
              <View className="min-w-0 flex-1">
                <Text variant="title" weight="semibold">
                  Use FairShare on all your devices
                </Text>
                <Text tone="muted" className="mt-1">
                  Sign in with Google to sync friends and groups you choose, and to share them with the people in them. What&apos;s on this phone stays as it is until you pick something to sync.
                </Text>
              </View>
            </View>
            <Button
              className="mt-5"
              block
              size="lg"
              label="Sign in with Google"
              loading={busy || auth.status === 'loading'}
              testID="signin-google"
              onPress={() =>
                void run(async () => {
                  const ok = await signInWithGoogle();
                  if (ok) toast('Signed in');
                })
              }
            />
          </View>
        ) : (
          <View className="flex-row items-center gap-3 rounded-lg bg-surface p-4" testID="account-card">
            {user.avatarUrl ? (
              <Image source={{ uri: user.avatarUrl }} style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityIgnoresInvertColors />
            ) : (
              <Avatar name={user.name || user.email} size={44} />
            )}
            <View className="min-w-0 flex-1">
              <Text weight="semibold" numberOfLines={1}>
                {user.name || 'Signed in'}
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {user.email}
              </Text>
            </View>
            <Button label="Sign out" variant="outline" size="sm" icon={LogOut} onPress={() => setSignOutOpen(true)} testID="signout" />
          </View>
        )}

        {user && sync.otherAccount ? (
          <View className="mt-5">
            <Callout
              icon={TriangleAlert}
              tone="debt"
              title="This phone holds data synced with another account"
              body="FairShare never mixes two accounts. Keep that data on this phone only, where it becomes local, or sign out and sign in with the other account."
            />
            <View className="mt-3 flex-row flex-wrap gap-2">
              <Button
                label="Keep it on this phone"
                size="sm"
                loading={busy}
                onPress={() =>
                  void run(async () => {
                    await keepEverythingLocal();
                    await restartSync();
                  }, 'That data is now on this phone only')
                }
              />
              <Button label="Sign out" size="sm" variant="outline" onPress={() => void run(signOut)} />
            </View>
          </View>
        ) : null}

        {user && !sync.otherAccount ? (
          <Section title="Sync">
            <Row
              icon={RefreshCw}
              label={STATE_LABEL[sync.state]}
              hint={[
                sync.lastSyncedAt ? `Last synced ${relativeTime(sync.lastSyncedAt)}` : 'Not synced yet',
                sync.pending > 0 ? `${sync.pending} ${sync.pending === 1 ? 'change' : 'changes'} waiting` : '',
                sync.state === 'error' && sync.lastError ? sync.lastError : '',
              ]
                .filter(Boolean)
                .join('. ')}
            >
              <Button label="Sync now" size="sm" variant="secondary" loading={busy || sync.state === 'syncing'} onPress={() => void run(syncNow)} testID="sync-now" />
            </Row>
            <Row icon={Cloud} label="Sync automatically" hint="When off, changes wait here until you tap Sync now">
              <Switch value={s.autoSync} onChange={(autoSync) => s.set({ autoSync })} label="Sync automatically" />
            </Row>
            <Row icon={Smartphone} label="This phone's name" hint="Shown to you on your other devices" stack>
              <TextField
                value={s.deviceName}
                placeholder={defaultDeviceName()}
                onChangeText={(t) => s.set({ deviceName: t.slice(0, 60) })}
                accessibilityLabel="This phone's name"
              />
            </Row>
          </Section>
        ) : null}

        {user && failed.length > 0 ? (
          <Section title="Changes that couldn't be saved" danger>
            {failed.map((f) => (
              <Row key={f.key} icon={TriangleAlert} label={ENTITY_LABEL[f.entity] ?? f.entity} hint={f.error}>
                <Button label="Use saved version" size="sm" variant="outline" loading={busy} onPress={() => void run(() => discardFailedChange(f.key), 'Took the saved version back')} />
              </Row>
            ))}
          </Section>
        ) : null}

        {user && !sync.otherAccount ? (
          <Section title="Backups">
            <NavRow icon={CloudUpload} label="Cloud backups" hint="Back up now, set a schedule or restore" onPress={() => router.push('/backups' as Href)} testID="account-backups" />
          </Section>
        ) : null}

        {user ? (
          <Section title="Invites">
            <NavRow icon={Link2} label="Join with an invite link" hint="Paste a link someone sent you" onPress={() => router.push('/join' as Href)} testID="join-link" />
          </Section>
        ) : null}

        <Section title="Safety copies">
          {safety.length === 0 ? (
            <View className="px-4 py-3.5">
              <Text variant="caption" tone="muted">
                FairShare saves a copy of everything here before moving data between this phone and your account. None yet.
              </Text>
            </View>
          ) : (
            safety.slice(0, 5).map((x) => (
              <Row key={x.id} icon={ShieldCheck} label={x.reason} hint={new Date(x.createdAt).toLocaleString()}>
                <Button
                  label="Save"
                  size="sm"
                  variant="ghost"
                  icon={RotateCcw}
                  onPress={() => void Share.share({ title: 'FairShare safety copy', message: x.json })}
                />
              </Row>
            ))
          )}
        </Section>
      </Screen>

      <ConfirmDialog
        open={signOutOpen}
        title="Sign out?"
        body={`${
          sync.pending > 0
            ? `${sync.pending} ${sync.pending === 1 ? "change hasn't" : "changes haven't"} synced yet. They stay here and sync when you sign in again.`
            : 'Everything is synced.'
        } What should happen to your synced friends and groups on this phone?`}
        confirmLabel="Sign out"
        danger={removeData === 'remove'}
        onCancel={() => setSignOutOpen(false)}
        onConfirm={() =>
          void run(async () => {
            if (removeData === 'remove') await removeSyncedData();
            await signOut();
            setSignOutOpen(false);
          }, 'Signed out')
        }
      >
        <Segmented<'keep' | 'remove'>
          value={removeData}
          onChange={setRemoveData}
          options={[
            { value: 'keep', label: 'Keep here' },
            { value: 'remove', label: 'Remove' },
          ]}
        />
        <Text variant="caption" tone="muted" className="mt-2">
          {removeData === 'keep'
            ? 'They stay readable here and sync again when you sign back in.'
            : 'They stay in your account. Data that was only on this phone stays. A safety copy is saved first.'}
        </Text>
      </ConfirmDialog>
    </View>
  );
}

function Callout({ icon, title, body, tone }: { icon: typeof Cloud; title: string; body: string; tone?: 'debt' }) {
  return (
    <View className={tone === 'debt' ? 'flex-row items-start gap-3 rounded-lg bg-debt/10 p-4' : 'flex-row items-start gap-3 rounded-lg bg-primary-soft/40 p-4'}>
      <Icon icon={icon} size={18} tone={tone ?? 'primary'} />
      <View className="min-w-0 flex-1">
        <Text weight="medium">{title}</Text>
        <Text variant="caption" tone="muted" className="mt-0.5">
          {body}
        </Text>
      </View>
    </View>
  );
}
