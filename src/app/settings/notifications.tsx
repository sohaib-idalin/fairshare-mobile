import { useEffect, useState } from 'react';
import { useAuth } from '@/cloud/auth';
import { disablePush, enablePush, getPushPrefs, listMutes, listPushDevices, pushSupported, PUSH_PREFS, removePushDevice, setMuted, setPushPref, type PushDevice, type PushPref } from '@/cloud/push';
import { useAppData } from '@/data/useData';
import { errorText, Line, Note, Panel, SignInGate, SwitchLine } from '@/features/settings/ui';
import { relativeTime } from '@/shared/lib/dates';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { Button } from '@/ui/Button';
import { Bell, BellOff } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { toast } from '@/ui/Toast';

const ALL_ON: Record<PushPref, boolean> = { expenses: true, payments: true, comments: true, joins: true };

export default function NotificationsPage() {
  const { c } = useTheme();
  const signedIn = useAuth((a) => a.status === 'signedIn');
  const enabled = useSettings((s) => s.pushEnabled);
  const data = useAppData();
  const [prefs, setPrefs] = useState<Record<PushPref, boolean> | null>(null);
  const [mutes, setMutes] = useState<Set<string>>(new Set());
  const [devices, setDevices] = useState<PushDevice[]>([]);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void getPushPrefs()
      .then((p) => live && setPrefs(p))
      .catch(() => undefined);
    void listMutes()
      .then((m) => live && setMutes(new Set(m.map((x) => `${x.kind}:${x.refId}`))))
      .catch(() => undefined);
    void listPushDevices()
      .then((d) => live && setDevices(d))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [signedIn, enabled, tick]);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
      setTick((n) => n + 1);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const sharedGroups = data ? data.groups.filter((g) => g.tier === 'shared' && !g.deletedAt) : [];
  const sharedFriends = data ? data.friends.filter((f) => f.tier === 'shared' && f.pairStatus === 'active' && !f.deletedAt) : [];
  const muteRows = [...sharedGroups.map((g) => ({ kind: 'group' as const, id: g.id, name: g.name })), ...sharedFriends.map((f) => ({ kind: 'pair' as const, id: f.id, name: f.name }))];

  return (
    <Screen title="Notifications" back>
      <SignInGate what="notifications" returnTo="/settings/notifications" />
      {signedIn ? (
        <>
          {!pushSupported() ? (
            <Note>Notifications work in the Android app. In a browser, turn them on in the web app.</Note>
          ) : (
            <Panel>
              <Line first label={enabled ? 'Notifications are on for this phone' : 'Get notified on this phone'} hint="When someone else changes a shared group or shared friend">
                {enabled ? (
                  <Button label="Turn off" size="sm" kind="outline" icon={<BellOff size={15} color={c.fg} />} busy={busy} onPress={() => void run(disablePush, 'Turned off')} />
                ) : (
                  <Button label="Turn on" size="sm" icon={<Bell size={15} color={c.primaryFg} />} busy={busy} onPress={() => void run(enablePush, 'Notifications on')} />
                )}
              </Line>
            </Panel>
          )}
          {devices.length > 0 ? (
            <Panel title="Devices getting notifications">
              {devices.map((d, i) => (
                <Line key={`${d.source}:${d.id}`} first={i === 0} label={d.thisDevice ? `${d.name} (this phone)` : d.name} hint={d.lastUsedAt ? `Last notified ${relativeTime(Date.parse(d.lastUsedAt))}` : `Added ${relativeTime(Date.parse(d.createdAt))}`}>
                  <Button label="Remove" size="sm" kind="ghost" disabled={busy} onPress={() => void run(() => (d.thisDevice ? disablePush() : removePushDevice(d)), 'Removed')} />
                </Line>
              ))}
            </Panel>
          ) : null}
          <Panel title="What to tell you about">
            {PUSH_PREFS.map((p, i) => (
              <SwitchLine
                key={p.key}
                first={i === 0}
                label={p.label}
                hint={p.hint}
                value={prefs?.[p.key] ?? true}
                onChange={(v) => {
                  const before = prefs;
                  setPrefs({ ...(prefs ?? ALL_ON), [p.key]: v });
                  void setPushPref(p.key, v).catch(() => {
                    setPrefs(before);
                    toast('Couldn’t save that. Try again when you’re online.');
                  });
                }}
              />
            ))}
          </Panel>
          {muteRows.length > 0 ? (
            <Panel title="Per group and friend">
              {muteRows.map((x, i) => {
                const key = `${x.kind}:${x.id}`;
                return (
                  <SwitchLine
                    key={key}
                    first={i === 0}
                    label={x.name}
                    hint={x.kind === 'group' ? 'Group' : 'Shared friend'}
                    value={!mutes.has(key)}
                    onChange={(on) => {
                      const next = new Set(mutes);
                      if (on) next.delete(key);
                      else next.add(key);
                      setMutes(next);
                      void setMuted(x.kind, x.id, !on).catch(() => {
                        setMutes(mutes);
                        toast('Couldn’t save that. Try again when you’re online.');
                      });
                    }}
                  />
                );
              })}
            </Panel>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
