import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { getPublicLink, publishPublicLink, revokePublicLink, type PublicLink } from '@/cloud/publicLinks';
import { DEFAULT_PUBLIC_OPTIONS, type PublicOptions } from '@/sync/publicSnapshot';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Copy, Link2Off, Share2 } from '@/ui/Icon';
import { SwitchRow } from '@/ui/Inputs';
import { QrCode } from '@/ui/QrCode';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { copyLink, shareLink } from './linkActions';

/** A read-only page anyone with the link can open (spec: public link + QR). */
export function PublicLinkSheet({ visible, onClose, kind, refId }: { visible: boolean; onClose: () => void; kind: 'pair' | 'group'; refId: string }) {
  const { c } = useTheme();
  const [link, setLink] = useState<PublicLink | null>(null);
  const [opts, setOpts] = useState<PublicOptions>(DEFAULT_PUBLIC_OPTIONS);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    getPublicLink(kind, refId)
      .then((l) => {
        if (!alive) return;
        setLink(l);
        if (l) setOpts(l.options);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [visible, kind, refId]);

  const save = async (next: PublicOptions) => {
    setOpts(next);
    setBusy(true);
    try {
      setLink(await publishPublicLink(kind, refId, next));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update the link.');
    } finally {
      setBusy(false);
    }
  };
  const change = (next: PublicOptions) => (link ? void save(next) : setOpts(next));

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Public read-only link"
      footer={link ? null : <Button label="Create public link" size="lg" busy={busy} onPress={() => void save(opts)} />}
    >
      <Text tone="muted">Anyone with the link can see balances and history, without an account. They can’t change anything.</Text>
      <SwitchRow label="Show initials only" hint="Names appear as initials, like “AL”." value={opts.maskNames} onChange={(v) => change({ ...opts, maskNames: v })} />
      <SwitchRow label="Include notes" hint="Off by default. Receipts and comments are never shown." value={opts.includeNotes} onChange={(v) => change({ ...opts, includeNotes: v })} />
      {link ? (
        <View style={{ gap: space.md }}>
          <QrCode value={link.url} size={170} label="QR code for the public link" />
          <View style={{ backgroundColor: c.muted, borderRadius: radius.md, padding: space.sm }}>
            <Text variant="caption" center selectable>
              {link.url}
            </Text>
          </View>
          <Text variant="caption" tone="muted" center>
            It updates each time this device syncs.
          </Text>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Copy" kind="tonal" icon={<Copy size={18} color={c.primary} />} onPress={() => void copyLink(link.url)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Share" icon={<Share2 size={18} color={c.primaryFg} />} onPress={() => void shareLink(link.url, 'FairShare balances')} />
            </View>
          </View>
          <Button
            label="Turn off"
            kind="danger"
            busy={busy}
            icon={<Link2Off size={18} color={c.debt} />}
            onPress={async () => {
              try {
                await revokePublicLink(link.token);
                setLink(null);
                toast('Public link turned off');
              } catch (e) {
                toast(e instanceof Error ? e.message : 'Could not turn it off.');
              }
            }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}
