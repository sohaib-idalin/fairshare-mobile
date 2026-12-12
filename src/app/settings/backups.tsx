import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/cloud/auth';
import { applyRestore, createBackup, deleteBackup, lastBackupAt, listBackups, planRestore, setBackupPinned, type BackupInfo, type RestorePlan } from '@/cloud/backup';
import { SCHEDULE_LABEL } from '@/cloud/backupPolicy';
import { errorText, formatBytes, Line, Note, Panel, SignInGate, SwitchLine } from '@/features/settings/ui';
import { relativeTime } from '@/shared/lib/dates';
import { useSettings, type BackupSchedule } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { CloudUpload, Pin, PinOff, RotateCcw, Trash2 } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

const SCHEDULES: BackupSchedule[] = ['hourly', 'daily', 'weekly', 'manual'];

function countsLine(c: Record<string, number>): string {
  const parts = [
    c.friends ? `${c.friends} friend${c.friends === 1 ? '' : 's'}` : '',
    c.groups ? `${c.groups} group${c.groups === 1 ? '' : 's'}` : '',
    c.expenses ? `${c.expenses} expense${c.expenses === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Empty';
}

export default function BackupsPage() {
  const { c } = useTheme();
  const signedIn = useAuth((a) => a.status === 'signedIn');
  const schedule = useSettings((s) => s.backupSchedule);
  const withFiles = useSettings((s) => s.backupIncludeAttachments);
  const params = useLocalSearchParams<{ restore?: string }>();
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');

  const [tick, setTick] = useState(0);
  const load = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    Promise.all([listBackups(), lastBackupAt()])
      .then(([l, t]) => {
        if (!live) return;
        setList(l);
        setLast(t);
      })
      .catch(() => toast('Couldn’t load your backups. Check your connection.'));
    return () => {
      live = false;
    };
  }, [signedIn, tick]);

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast(done);
      load();
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (b: BackupInfo) => {
    const ok = await confirm({ title: 'Delete this backup?', message: `The backup from ${new Date(b.createdAt).toLocaleString()} is removed from your account. This can’t be undone.`, confirmLabel: 'Delete', destructive: true });
    if (ok) await run(`d:${b.id}`, () => deleteBackup(b.id), 'Backup deleted');
  };

  const newest = list?.[0];
  return (
    <Screen title="Backup and restore" back>
      <SignInGate what="cloud backups" returnTo="/settings/backups" />
      {signedIn ? (
        <>
          {params.restore === '1' && list && list.length > 0 ? <Note>Your account has backups from another device. Pick one below and tap Restore to bring it here.</Note> : null}
          <Panel>
            <Line first label="Back up now" hint={newest ? `Last backup ${relativeTime(Date.parse(newest.createdAt))} · ${formatBytes(newest.sizeBytes)}` : last ? `Last backup ${relativeTime(last)}` : 'No backups yet'}>
              <Button label="Back up" size="sm" icon={<CloudUpload size={15} color={c.primaryFg} />} busy={busy === 'now'} disabled={!!busy} onPress={() => void run('now', () => createBackup('manual'), 'Backed up')} />
            </Line>
            <Line label="Automatic backups" hint="Only when something changed since the last one" stack>
              <View style={{ gap: space.xs }}>
                {SCHEDULES.map((v) => (
                  <Button key={v} label={SCHEDULE_LABEL[v]} size="sm" kind={schedule === v ? 'tonal' : 'ghost'} onPress={() => useSettings.getState().set({ backupSchedule: v })} accessibilityHint={schedule === v ? 'Selected' : 'Choose this schedule'} />
                ))}
              </View>
            </Line>
            <SwitchLine label="Include receipts and photos" hint="Makes backups larger" value={withFiles} onChange={(v) => useSettings.getState().set({ backupIncludeAttachments: v })} />
          </Panel>
          <Text variant="caption" tone="muted" style={{ paddingHorizontal: space.sm, marginBottom: space.md }}>
            Backups are stored in your account and only you can open them, but they aren’t end-to-end encrypted. FairShare keeps your last 10, one a day for the last 7 days, and any you pin.
          </Text>
          <Panel title="Your backups">
            {list === null ? (
              <Line first label="Loading…" />
            ) : list.length === 0 ? (
              <Line first label="No backups yet" hint="Tap Back up to make your first one." />
            ) : (
              list.map((b, i) => (
                <Line key={b.id} first={i === 0} stack label={`${new Date(b.createdAt).toLocaleString()}${b.pinned ? ' · pinned' : ''}`} hint={`${b.deviceName} · ${b.kind === 'auto' ? 'Automatic' : 'Manual'} · ${formatBytes(b.sizeBytes)} · ${countsLine(b.counts)}`}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                    <Button
                      label="Restore"
                      size="sm"
                      kind="outline"
                      icon={<RotateCcw size={15} color={c.fg} />}
                      busy={busy === `r:${b.id}`}
                      disabled={!!busy}
                      onPress={() =>
                        void run(`r:${b.id}`, async () => {
                          setMode('merge');
                          setPlan(await planRestore(b.id));
                        })
                      }
                    />
                    <Button label={b.pinned ? 'Unpin' : 'Pin'} size="sm" kind="ghost" icon={b.pinned ? <PinOff size={15} color={c.primary} /> : <Pin size={15} color={c.primary} />} disabled={!!busy} onPress={() => void run(`p:${b.id}`, () => setBackupPinned(b.id, !b.pinned), b.pinned ? 'Unpinned' : 'Pinned: this backup is kept')} />
                    <Button label="Delete" size="sm" kind="ghost" icon={<Trash2 size={15} color={c.primary} />} disabled={!!busy} onPress={() => void remove(b)} />
                  </View>
                </Line>
              ))
            )}
          </Panel>
        </>
      ) : null}
      <Sheet
        visible={!!plan}
        onClose={() => setPlan(null)}
        title="Restore this backup?"
        footer={
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Cancel" kind="ghost" onPress={() => setPlan(null)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={mode === 'replace' ? 'Replace my data' : 'Merge'}
                kind={mode === 'replace' ? 'danger' : 'primary'}
                busy={busy === 'apply'}
                onPress={() => {
                  const p = plan;
                  if (!p) return;
                  void run(
                    'apply',
                    async () => {
                      await applyRestore(p, mode);
                      setPlan(null);
                    },
                    'Restored',
                  );
                }}
              />
            </View>
          </View>
        }
      >
        {plan ? (
          <View style={{ gap: space.md }}>
            <Text tone="muted">
              From {plan.file.deviceName}, {new Date(plan.file.createdAt).toLocaleString()}.
            </Text>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {[
                { t: 'In the backup', v: plan.preview },
                { t: 'On this phone now', v: plan.current },
              ].map((x) => (
                <View key={x.t} style={{ flex: 1, backgroundColor: c.muted, borderRadius: radius.md, padding: space.sm, gap: 2 }}>
                  <Text variant="caption" tone="muted" center>
                    {x.t}
                  </Text>
                  <Text variant="caption" center>
                    {x.v.friends} friends · {x.v.groups} groups
                  </Text>
                  <Text variant="caption" center>
                    {x.v.transactions + x.v.expenses} entries
                  </Text>
                </View>
              ))}
            </View>
            <Segmented<'merge' | 'replace'>
              label="How to restore"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'merge', label: 'Merge' },
                { value: 'replace', label: 'Replace' },
              ]}
            />
            <Text variant="caption" tone="muted">
              {mode === 'merge' ? `Adds what’s missing and keeps the newer version of anything in both${plan.preview.conflicts ? ` (${plan.preview.conflicts} in both)` : ''}.` : 'Everything on this phone is replaced by the backup.'} Your current data is saved as a file first, and a safety copy is kept on this phone.
            </Text>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
