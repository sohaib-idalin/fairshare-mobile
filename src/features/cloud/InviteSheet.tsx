import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { createInvite, revokeInvites, type InviteLink } from '@/sync/tiers';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Copy, Link2Off, RefreshCw, Share2 } from '@/ui/Icon';
import { QrCode } from '@/ui/QrCode';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { copyLink, shareLink } from './linkActions';

/** Shows an invite link with its QR code (spec: Invite flow). */
export function InviteSheet({ visible, onClose, kind, refId, title, initial }: { visible: boolean; onClose: () => void; kind: 'pair' | 'group'; refId: string; title: string; initial?: InviteLink | null }) {
  const { c } = useTheme();
  const [link, setLink] = useState<InviteLink | null>(initial ?? null);
  const [busy, setBusy] = useState(false);
  const [seenInitial, setSeenInitial] = useState(initial);
  if (initial !== seenInitial) {
    setSeenInitial(initial);
    if (initial) setLink(initial);
  }

  useEffect(() => {
    if (!visible || link) return;
    let alive = true;
    createInvite(kind, refId)
      .then((l) => alive && setLink(l))
      .catch((e: unknown) => toast(e instanceof Error ? e.message : 'Could not make a link.'));
    return () => {
      alive = false;
    };
  }, [visible, link, kind, refId]);

  const renew = async () => {
    setBusy(true);
    try {
      setLink(await createInvite(kind, refId));
      toast('New link made. The old one no longer works.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not make a link.');
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      await revokeInvites(kind, refId);
      setLink(null);
      toast('Invite link turned off');
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not turn the link off.');
    } finally {
      setBusy(false);
    }
  };

  const expires = link ? new Date(link.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <Text tone="muted" center>
        {kind === 'pair' ? 'Works once, for one person.' : 'Anyone with this link can join after signing in.'}
      </Text>
      {link ? (
        <View style={{ gap: space.md }}>
          <QrCode value={link.url} label="QR code for the invite link" />
          <View style={{ backgroundColor: c.muted, borderRadius: radius.md, padding: space.sm }}>
            <Text variant="caption" center selectable>
              {link.url}
            </Text>
          </View>
          <Text variant="caption" tone="muted" center>
            Works until {expires}.
          </Text>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Copy" kind="tonal" icon={<Copy size={18} color={c.primary} />} onPress={() => void copyLink(link.url)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Share" icon={<Share2 size={18} color={c.primaryFg} />} onPress={() => void shareLink(link.url, 'Join me on FairShare')} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="New link" kind="ghost" size="sm" busy={busy} icon={<RefreshCw size={16} color={c.primary} />} onPress={() => void renew()} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Turn off" kind="danger" size="sm" disabled={busy} icon={<Link2Off size={16} color={c.debt} />} onPress={() => void turnOff()} />
            </View>
          </View>
        </View>
      ) : (
        <View style={{ height: 216, width: 216, alignSelf: 'center', borderRadius: radius.md, backgroundColor: c.muted }} />
      )}
    </Sheet>
  );
}
