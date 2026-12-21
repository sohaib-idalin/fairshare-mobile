import { useEffect, useState } from "react";
import { Share, View } from "react-native";
import { Globe, Link2Off, Share2 } from "lucide-react-native";
import { TopBar } from "@/ui/TopBar";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Button, IconButton } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/Dialog";
import { useToast } from "@/ui/Toast";
import { Row, Section } from "@/ui/SettingsRows";
import { useAppData } from "@/data/useData";
import { relativeTime } from "@/lib/dates";
import { useAuth } from "@/cloud/auth";
import { listPublicLinks, revokeAllPublicLinks, revokePublicLink, type PublicLink } from "@/cloud/publicLinks";
import { errorText } from "@/features/cloud/errors";

/** What leaves the phone, and every public read-only link this account has, with a way to turn each off. */
export default function PrivacyScreen() {
  const user = useAuth((a) => a.user);
  const data = useAppData();
  const toast = useToast();
  const [links, setLinks] = useState<PublicLink[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  const [tick, setTick] = useState(0);
  const load = () => setTick((t) => t + 1);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    listPublicLinks().then(
      (l) => {
        if (!alive) return;
        setLinks(l);
        setFailed(false);
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [user, tick]);

  const nameOf = (l: PublicLink) =>
    (l.kind === "group" ? data.groups.find((g) => g.id === l.refId)?.name : data.friends.find((f) => f.id === l.refId)?.name) ??
    "Removed";

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await fn();
      toast(done);
      load();
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View className="flex-1 bg-bg" testID="privacy-screen">
      <TopBar back title="Privacy" subtitle="What leaves this phone" />
      <Screen bottomSpace={32}>
        <View className="mx-5 mb-6 gap-2">
          <Text variant="label" weight="normal" tone="muted">
            No analytics, no trackers and no advertising. Friends and groups that stay on this phone never leave it.
          </Text>
          <Text variant="label" weight="normal" tone="muted">
            What you sync, share or back up is stored in your FairShare account. Access rules let only you, and the people you
            share a friend or group with, read it. A public link is the one way someone without an account can see anything.
          </Text>
        </View>

        {!user ? (
          <View className="mx-5 rounded-lg border border-border/50 bg-surface p-4">
            <Text weight="medium">No public links</Text>
            <Text variant="label" weight="normal" tone="muted" className="mt-1">
              Public links need a signed-in account and a shared friend or group, so there are none from this phone.
            </Text>
          </View>
        ) : (
          <>
            <Section title="Active public links">
              {links === null ? (
                <View className="px-4 py-3.5">
                  <Text variant="caption" tone="muted">
                    {failed ? "Your links couldn't be loaded. Check your connection." : "Loading…"}
                  </Text>
                </View>
              ) : links.length === 0 ? (
                <View className="px-4 py-3.5">
                  <Text variant="caption" tone="muted">
                    No public links. Make one from a shared group or friend, under Sharing.
                  </Text>
                </View>
              ) : (
                links.map((l) => (
                  <Row
                    key={l.token}
                    icon={Globe}
                    label={nameOf(l)}
                    hint={[
                      l.kind === "group" ? "Group" : "Shared friend",
                      `updated ${relativeTime(Date.parse(l.updatedAt))}`,
                      l.options.maskNames ? "names hidden" : "",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  >
                    <View className="flex-row items-center gap-1">
                      <IconButton icon={Share2} label="Send link" onPress={() => void Share.share({ message: l.url, url: l.url })} />
                      <Button
                        label="Turn off"
                        icon={Link2Off}
                        size="sm"
                        variant="ghost"
                        loading={busy === l.token}
                        disabled={!!busy}
                        onPress={() => void run(l.token, () => revokePublicLink(l.token), "Link turned off")}
                      />
                    </View>
                  </Row>
                ))
              )}
            </Section>
            {links && links.length > 1 ? (
              <View className="px-5">
                <Button label="Turn off all public links" variant="outline" block disabled={!!busy} onPress={() => setConfirmAll(true)} />
              </View>
            ) : null}
          </>
        )}
      </Screen>
      <ConfirmDialog
        open={confirmAll}
        title="Turn off every public link?"
        body="Anyone who has one of these links will see that it isn't available."
        confirmLabel="Turn off all"
        danger
        onCancel={() => setConfirmAll(false)}
        onConfirm={() => {
          setConfirmAll(false);
          void run("all", revokeAllPublicLinks, "All public links turned off");
        }}
      />
    </View>
  );
}
