import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/cloud/auth';
import { listPublicLinks, revokeAllPublicLinks, revokePublicLink, type PublicLink } from '@/cloud/publicLinks';
import { useAppData } from '@/data/useData';
import { copyLink } from '@/features/cloud/linkActions';
import { errorText, Line, Note, Panel, SignInGate } from '@/features/settings/ui';
import { relativeTime } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Copy, Link2Off } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { toast } from '@/ui/Toast';

export default function PrivacyPage() {
  const { c } = useTheme();
  const signedIn = useAuth((a) => a.status === 'signedIn');
  const data = useAppData();
  const [links, setLinks] = useState<PublicLink[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    void listPublicLinks()
      .then(setLinks)
      .catch(() => toast('Couldn’t load your links. Check your connection.'));
  }, []);
  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  const nameOf = (l: PublicLink) => (l.kind === 'group' ? data?.groups.find((g) => g.id === l.refId)?.name : data?.friends.find((f) => f.id === l.refId)?.name) ?? 'Removed';

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast(done);
      load();
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const offAll = async () => {
    const ok = await confirm({ title: 'Turn off every public link?', message: 'Anyone who has one of these links will see “This link isn’t available”.', confirmLabel: 'Turn off all', destructive: true });
    if (ok) await run(revokeAllPublicLinks, 'All public links turned off');
  };

  return (
    <Screen title="Privacy" back>
      <SignInGate what="public links" returnTo="/settings/privacy" />
      {signedIn ? (
        <>
          <Note>A public link lets anyone who has it see balances and history for one group or shared friend, without signing in. Turn a link off and it stops working at once.</Note>
          <Panel title="Active public links">
            {links === null ? (
              <Line first label="Loading…" />
            ) : links.length === 0 ? (
              <Line first label="No public links" hint="Make one from a group’s or shared friend’s sharing card." />
            ) : (
              links.map((l, i) => (
                <Line key={l.token} first={i === 0} stack label={nameOf(l)} hint={`${l.kind === 'group' ? 'Group' : 'Shared friend'} · updated ${relativeTime(Date.parse(l.updatedAt))}${l.options.maskNames ? ' · names hidden' : ''}`}>
                  <View style={{ flexDirection: 'row', gap: space.sm }}>
                    <Button label="Copy link" size="sm" kind="ghost" icon={<Copy size={15} color={c.primary} />} onPress={() => void copyLink(l.url)} />
                    <Button label="Turn off" size="sm" kind="ghost" icon={<Link2Off size={15} color={c.primary} />} busy={busy} onPress={() => void run(() => revokePublicLink(l.token), 'Link turned off')} />
                  </View>
                </Line>
              ))
            )}
          </Panel>
          {links && links.length > 1 ? <Button label="Turn off all public links" kind="outline" busy={busy} onPress={() => void offAll()} /> : null}
        </>
      ) : null}
    </Screen>
  );
}
