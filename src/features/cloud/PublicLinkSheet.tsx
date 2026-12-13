import { useEffect, useRef, useState } from "react";
import { Share, View } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { Link2Off, Share2 } from "lucide-react-native";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { Button } from "@/ui/Button";
import { Switch } from "@/ui/Controls";
import { QrCode } from "@/ui/QrCode";
import { useToast } from "@/ui/Toast";
import { getPublicLink, publishPublicLink, revokePublicLink, type PublicLink } from "@/cloud/publicLinks";
import { DEFAULT_PUBLIC_OPTIONS, type PublicOptions } from "@/sync/publicSnapshot";
import { errorText } from "./errors";

function Option({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="min-w-0 flex-1">
        <Text weight="medium">{label}</Text>
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      </View>
      <Switch value={value} onChange={onChange} label={label} />
    </View>
  );
}

/**
 * A read-only page anyone with the link can open, for one shared group or
 * friend, like the web app's. It shows names (or initials), amounts and dates,
 * never receipts or comments, and updates each time this phone syncs.
 */
export function PublicLinkSheet({ kind, refId, title, onClose }: { kind: "pair" | "group"; refId: string; title: string; onClose: () => void }) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const [link, setLink] = useState<PublicLink | null>(null);
  const [opts, setOpts] = useState<PublicOptions>(DEFAULT_PUBLIC_OPTIONS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    sheet.current?.present();
    getPublicLink(kind, refId)
      .then((l) => {
        setLink(l);
        if (l) setOpts(l.options);
      })
      .catch((e: unknown) => toast(errorText(e)))
      .finally(() => setLoading(false));
    // Runs once, when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (next: PublicOptions) => {
    setOpts(next);
    setBusy(true);
    try {
      setLink(await publishPublicLink(kind, refId, next));
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const change = (next: PublicOptions) => (link ? void save(next) : setOpts(next));

  return (
    <Sheet ref={sheet} title="Public read-only link" onDismiss={onClose}>
      <View className="gap-4 pb-2" testID="public-link-sheet">
        <Text tone="muted">
          Anyone with the link can see balances and history, without an account. They can&apos;t change anything.
        </Text>
        <Option
          label="Show initials only"
          hint="Names appear as initials, like AL"
          value={opts.maskNames}
          onChange={(maskNames) => change({ ...opts, maskNames })}
        />
        <Option
          label="Include notes"
          hint="Receipts and comments are never shown"
          value={opts.includeNotes}
          onChange={(includeNotes) => change({ ...opts, includeNotes })}
        />
        {link ? (
          <>
            <View className="items-center">
              <QrCode value={link.url} label={`QR code for the public link to ${title}`} />
            </View>
            <View className="rounded-md bg-muted/60 px-3 py-3">
              <Text selectable numberOfLines={2} weight="medium" className="text-center">
                {link.url}
              </Text>
              <Text variant="caption" tone="muted" className="mt-1 text-center">
                It updates each time this phone syncs.
              </Text>
            </View>
            <View className="flex-row gap-2">
              <Button
                label="Send link"
                icon={Share2}
                className="flex-1"
                onPress={() => void Share.share({ message: link.url, url: link.url, title })}
              />
              <Button
                label="Turn off"
                icon={Link2Off}
                variant="ghost"
                className="flex-1"
                loading={busy}
                testID="public-link-off"
                onPress={async () => {
                  setBusy(true);
                  try {
                    await revokePublicLink(link.token);
                    setLink(null);
                    toast("Public link turned off");
                  } catch (e) {
                    toast(errorText(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </View>
          </>
        ) : (
          <Button
            label={loading ? "Checking…" : "Create public link"}
            block
            disabled={loading}
            loading={busy}
            testID="public-link-create"
            onPress={() => void save(opts)}
          />
        )}
      </View>
    </Sheet>
  );
}
