import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { signInWithGoogle, signOut, useAuth } from '@/cloud/auth';
import { forgetThisDevice } from '@/cloud/push';
import { isCloudConfigured } from '@/cloud/config';
import type { Friend } from '@/domain/types';
import { useSettings } from '@/state/settings';
import { syncNow, useSync, type SyncState } from '@/sync/controller';
import { makeFriendPrivate } from '@/sync/tiers';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Cloud, CloudOff, HardDrive, LogOut, RefreshCw } from '@/ui/Icon';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

function errorText(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.';
}

const STATE_LABEL: Record<SyncState, string> = {
  off: 'Sync is off',
  idle: 'Up to date',
  syncing: 'Syncing…',
  offline: 'Offline. Changes wait on this phone.',
  error: 'Sync hit a problem',
};

function since(ts: number | null): string {
  if (!ts) return '';
  const min = Math.round((Date.now() - ts) / 60_000);
  if (min < 1) return ' · just now';
  if (min < 60) return ` · ${min} min ago`;
  return ` · ${Math.round(min / 60)} h ago`;
}

/** Sign in with Google, see sync status, sync now, sign out. */
export function AccountCard() {
  const { c } = useTheme();
  const { status, user } = useAuth();
  const sync = useSync();
  const autoSync = useSettings((s) => s.autoSync);
  const [busy, setBusy] = useState(false);

  if (!isCloudConfigured()) return null;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (status !== 'signedIn' || !user) {
    return (
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
          <HardDrive size={22} color={c.primary} />
          <Text style={{ flex: 1 }} tone="muted">
            Sign in to keep your data safe and see it on the web app and your other devices.
          </Text>
        </View>
        <Button label="Sign in with Google" icon={<Cloud size={18} color={c.primaryFg} />} busy={busy || status === 'loading'} onPress={() => void run(signInWithGoogle)} />
      </Card>
    );
  }

  const label = autoSync ? STATE_LABEL[sync.state] : 'Automatic sync is off';
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <Avatar name={user.name || user.email} size={44} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {user.name || user.email}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {user.email}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
        {sync.state === 'offline' || sync.state === 'error' ? <CloudOff size={16} color={c.debt} /> : <Cloud size={16} color={c.credit} />}
        <Text variant="caption" tone="muted" style={{ flex: 1 }}>
          {label}
          {sync.state === 'idle' ? since(sync.lastSyncedAt) : ''}
          {sync.pending ? ` · ${sync.pending} waiting` : ''}
        </Text>
      </View>
      {sync.state === 'error' && sync.lastError ? (
        <Text variant="caption" tone="muted">
          {sync.lastError}
        </Text>
      ) : null}
      {sync.otherAccount ? (
        <Text variant="caption" tone="muted">
          The synced data on this phone belongs to {sync.otherAccount}. Sign in with that account to keep syncing it.
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button style={{ flex: 1 }} kind="tonal" size="sm" label="Sync now" icon={<RefreshCw size={16} color={c.primary} />} busy={sync.state === 'syncing'} onPress={() => void run(syncNow)} />
        <Button style={{ flex: 1 }} kind="ghost" size="sm" label="Sign out" icon={<LogOut size={16} color={c.fg} />} disabled={busy} onPress={() => void run(async () => {
          await forgetThisDevice();
          await signOut();
        })} />
      </View>
    </Card>
  );
}

/** On a friend's screen: whether their history is only on this phone or synced to the account. */
export function FriendSyncCard({ friend }: { friend: Friend }) {
  const { c } = useTheme();
  const status = useAuth((s) => s.status);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!isCloudConfigured()) return null;

  if (friend.tier !== 'local') {
    return (
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center' }}>
        <Cloud size={14} color={c.credit} />
        <Text variant="caption" tone="muted">
          {friend.tier === 'shared' ? `Shared with ${friend.name}` : 'Synced to your account'}
        </Text>
      </View>
    );
  }

  const signedIn = status === 'signedIn';
  return (
    <>
      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
          <HardDrive size={20} color={c.primary} />
          <Text variant="caption" tone="muted" style={{ flex: 1 }}>
            {signedIn ? 'On this phone only. Sync it to keep it safe and see it on your other devices.' : 'On this phone only. Sign in under Settings to sync it.'}
          </Text>
        </View>
        {signedIn ? <Button kind="tonal" size="sm" label="Sync to my account" icon={<Cloud size={16} color={c.primary} />} onPress={() => setConfirm(true)} /> : null}
      </Card>
      <Sheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        title={`Sync ${friend.name} to your account?`}
        footer={
          <Button
            label="Sync"
            busy={busy}
            onPress={() => {
              setBusy(true);
              makeFriendPrivate(friend.id)
                .then((id) => {
                  setConfirm(false);
                  toast('Syncing to your account');
                  // Moving into the account can give a friend a new id.
                  if (id !== friend.id) router.replace(`/friend/${id}`);
                })
                .catch((e: unknown) => toast(errorText(e)))
                .finally(() => setBusy(false));
            }}
          />
        }
      >
        <Text tone="muted">Their history is copied to your Google account and kept up to date on every device you sign in on. Only you can see it.</Text>
      </Sheet>
    </>
  );
}
