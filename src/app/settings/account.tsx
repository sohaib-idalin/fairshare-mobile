import { useState } from 'react';
import { View } from 'react-native';
import { signOut, useAuth } from '@/cloud/auth';
import { defaultDeviceName } from '@/cloud/device';
import { forgetThisDevice } from '@/cloud/push';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/useData';
import { getDeviceId } from '@/domain/ids';
import { errorText, Line, Note, Panel, SignInGate, SwitchLine } from '@/features/settings/ui';
import { saveTextFile } from '@/platform/dataFiles';
import { relativeTime } from '@/shared/lib/dates';
import { useSettings } from '@/state/settings';
import { discardFailedChange, restartSync, syncNow, useSync, type SyncState } from '@/sync/controller';
import { keepEverythingLocal, removeSyncedData } from '@/sync/tiers';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Download, LogOut, RefreshCw } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

const STATE_LABEL: Record<SyncState, string> = {
  off: 'Not syncing',
  idle: 'Up to date',
  syncing: 'Syncing…',
  offline: 'Offline: changes are saved here and sync later',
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

export default function AccountPage() {
  const { c } = useTheme();
  const auth = useAuth();
  const sync = useSync();
  const autoSync = useSettings((s) => s.autoSync);
  const deviceName = useSettings((s) => s.deviceName);
  const [busy, setBusy] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [removeData, setRemoveData] = useState<'keep' | 'remove'>('keep');
  const [diag, setDiag] = useState(false);
  const failed = useLiveQuery(() => db.outbox.where('status').equals('failed').toArray(), []) ?? [];
  const safety = useLiveQuery(async () => (await db.safetyExports.toArray()).sort((a, b) => b.createdAt - a.createdAt), []) ?? [];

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
    <Screen title="Account and sync" back>
      <SignInGate what="sync" returnTo="/settings/account" />
      {user ? (
        <>
          <Panel>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md }}>
              <Avatar name={user.name || user.email} size={44} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {user.name || 'Signed in'}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {user.email}
                </Text>
              </View>
              <Button label="Sign out" size="sm" kind="outline" icon={<LogOut size={15} color={c.fg} />} onPress={() => setSignOutOpen(true)} />
            </View>
          </Panel>
          {sync.otherAccount ? (
            <Note tone="warn">
              <View style={{ gap: space.sm }}>
                <Text variant="bodyStrong">This phone holds data synced with another account</Text>
                <Text variant="caption" tone="muted">
                  FairShare never mixes two accounts. Keep that data on this phone only (it becomes Local and stays here), or sign out and sign back in with the other account.
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  <Button
                    label="Keep it on this phone only"
                    size="sm"
                    busy={busy}
                    onPress={() =>
                      void run(async () => {
                        await keepEverythingLocal();
                        await restartSync();
                      }, 'That data is now Local')
                    }
                  />
                  <Button label="Sign out" size="sm" kind="outline" onPress={() => void run(signOut)} />
                </View>
              </View>
            </Note>
          ) : (
            <Panel title="Sync">
              <Line
                first
                label={STATE_LABEL[sync.state]}
                hint={`${sync.lastSyncedAt ? `Last synced ${relativeTime(sync.lastSyncedAt)}` : 'Not synced yet'}${sync.pending > 0 ? ` · ${sync.pending} change${sync.pending === 1 ? '' : 's'} waiting` : ''}${sync.lastError && sync.state === 'error' ? ` · ${sync.lastError}` : ''}`}
              >
                <Button label="Sync now" size="sm" kind="outline" icon={<RefreshCw size={15} color={c.fg} />} busy={busy || sync.state === 'syncing'} onPress={() => void run(syncNow)} />
              </Line>
              <SwitchLine label="Sync automatically" hint="Off: changes wait here until you tap Sync now" value={autoSync} onChange={(v) => useSettings.getState().set({ autoSync: v })} />
              <Line label="This phone’s name" hint="Shown on backups and notification settings" stack>
                <Field label="Phone name" value={deviceName} placeholder={defaultDeviceName()} onChangeText={(t) => useSettings.getState().set({ deviceName: t.slice(0, 60) })} />
              </Line>
            </Panel>
          )}
          {failed.length > 0 ? (
            <Panel title="Changes that couldn’t be saved">
              {failed.map((f, i) => (
                <Line key={f.key} first={i === 0} label={ENTITY_LABEL[f.entity] ?? f.entity} hint={f.error ?? undefined} stack>
                  <Button label="Use saved version" size="sm" kind="outline" busy={busy} onPress={() => void run(() => discardFailedChange(f.key), 'Took the saved version back')} />
                </Line>
              ))}
            </Panel>
          ) : null}
        </>
      ) : null}
      <Panel title="Safety copies">
        {safety.length === 0 ? (
          <Line first label="None yet" hint="FairShare saves a copy of everything here before moving data between Local and your account, and before a restore." />
        ) : (
          safety.map((x, i) => (
            <Line key={x.id} first={i === 0} label={x.reason} hint={new Date(x.createdAt).toLocaleString()}>
              <Button label="Save" size="sm" kind="ghost" icon={<Download size={15} color={c.primary} />} accessibilityHint="Saves this copy as a file" onPress={() => void saveTextFile(`fairshare-safety-${new Date(x.createdAt).toISOString().slice(0, 10)}.json`, x.json).catch((e: unknown) => toast(errorText(e)))} />
            </Line>
          ))
        )}
      </Panel>
      <Panel title="Diagnostics">
        {diag ? (
          <View style={{ padding: space.md, gap: 2 }}>
            {[`sign-in: ${auth.status}`, `sync: ${sync.state}${sync.otherAccount ? ' (other account)' : ''}`, `waiting: ${sync.pending} · failed: ${sync.failed}`, `device: ${getDeviceId()}`].map((l) => (
              <Text key={l} variant="caption" tone="muted" selectable style={{ fontFamily: 'monospace' }}>
                {l}
              </Text>
            ))}
          </View>
        ) : (
          <Line first label="Show diagnostics" hint="Details that help when something goes wrong">
            <Button label="Show" size="sm" kind="ghost" onPress={() => setDiag(true)} />
          </Line>
        )}
      </Panel>
      <Sheet
        visible={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign out?"
        footer={
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Cancel" kind="ghost" onPress={() => setSignOutOpen(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Sign out"
                kind={removeData === 'remove' ? 'danger' : 'primary'}
                busy={busy}
                onPress={() =>
                  void run(async () => {
                    if (removeData === 'remove') await removeSyncedData();
                    await forgetThisDevice().catch(() => undefined);
                    await signOut();
                    setSignOutOpen(false);
                  }, 'Signed out')
                }
              />
            </View>
          </View>
        }
      >
        <View style={{ gap: space.md }}>
          <Text tone="muted">
            {sync.pending > 0 ? `${sync.pending} change${sync.pending === 1 ? ' hasn’t' : 's haven’t'} synced yet. They stay on this phone and sync when you sign in again.` : 'Everything is synced.'} What should happen to your synced friends and groups on this phone?
          </Text>
          <Segmented<'keep' | 'remove'>
            label="Synced data on this phone"
            value={removeData}
            onChange={setRemoveData}
            options={[
              { value: 'keep', label: 'Keep' },
              { value: 'remove', label: 'Remove' },
            ]}
          />
          <Text variant="caption" tone="muted">
            {removeData === 'keep' ? 'They stay readable here and sync again when you sign back in with this account.' : 'They stay in your account. Your Local-only data stays here. A safety copy is saved first.'}
          </Text>
        </View>
      </Sheet>
    </Screen>
  );
}
