import { useEffect, useState } from "react";
import { View } from "react-native";
import { CloudUpload, ImageIcon, Pin, PinOff, RotateCcw, Trash2 } from "lucide-react-native";
import { TopBar } from "@/ui/TopBar";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/Button";
import { Segmented, Switch } from "@/ui/Controls";
import { ConfirmDialog } from "@/ui/Dialog";
import { useToast } from "@/ui/Toast";
import { Row, Section } from "@/ui/SettingsRows";
import { useSettings, type BackupSchedule } from "@/features/settings/store";
import { relativeTime } from "@/lib/dates";
import { useAuth } from "@/cloud/auth";
import {
  applyRestore,
  createBackup,
  deleteBackup,
  lastBackupAt,
  listBackups,
  planRestore,
  setBackupPinned,
  type BackupInfo,
  type RestorePlan,
} from "@/cloud/backup";
import { errorText } from "@/features/cloud/errors";
import { formatBytes } from "@/lib/bytes";

const SCHEDULES: { value: BackupSchedule; label: string }[] = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "manual", label: "Off" },
];

function countsLine(c: Record<string, number>): string {
  const n = (k: string, one: string, many: string) => (c[k] ? `${c[k]} ${c[k] === 1 ? one : many}` : "");
  const parts = [n("friends", "friend", "friends"), n("groups", "group", "groups"), n("expenses", "expense", "expenses")].filter(Boolean);
  return parts.length ? parts.join(", ") : "Empty";
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Cloud backups: back up now, the automatic schedule, and each saved backup with restore, pin and delete. */
export default function BackupsScreen() {
  const user = useAuth((a) => a.user);
  const s = useSettings();
  const toast = useToast();
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [deleting, setDeleting] = useState<BackupInfo | null>(null);

  const [tick, setTick] = useState(0);
  const load = () => setTick((t) => t + 1);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    Promise.all([listBackups(), lastBackupAt()]).then(
      ([l, t]) => {
        if (!alive) return;
        setList(l);
        setLast(t);
        setFailed(false);
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [user, tick]);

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

  const newest = list?.[0];
  // The web app also offers hourly; a phone shows it only if it was picked there.
  const schedules = s.backupSchedule === "hourly" ? [{ value: "hourly" as const, label: "Hourly" }, ...SCHEDULES] : SCHEDULES;

  return (
    <View className="flex-1 bg-bg" testID="backups-screen">
      <TopBar back title="Cloud backups" subtitle="Copies kept in your account" />
      <Screen bottomSpace={32}>
        {!user ? (
          <View className="mx-5 rounded-lg border border-border/60 bg-surface p-4">
            <Text weight="medium">Sign in to use cloud backups</Text>
            <Text variant="label" weight="normal" tone="muted" className="mt-1">
              Backups are kept in your FairShare account. Sign in with Google from Settings, then come back here. Export all
              data in Settings works without an account.
            </Text>
          </View>
        ) : (
          <>
            <Section title="Back up">
              <Row
                icon={CloudUpload}
                label="Back up now"
                hint={
                  newest
                    ? `Last backup ${relativeTime(Date.parse(newest.createdAt))}, ${formatBytes(newest.sizeBytes)}`
                    : last
                      ? `Last backup ${relativeTime(last)}`
                      : "No backups yet"
                }
              >
                <Button
                  label="Back up"
                  size="sm"
                  loading={busy === "now"}
                  disabled={!!busy}
                  onPress={() => void run("now", () => createBackup("manual"), "Backed up")}
                  testID="backup-now"
                />
              </Row>
              <Row icon={RotateCcw} label="Automatic backups" hint="After a sync, only when something changed" stack>
                <Segmented<BackupSchedule>
                  value={s.backupSchedule}
                  onChange={(backupSchedule) => s.set({ backupSchedule })}
                  options={schedules}
                />
              </Row>
              <Row icon={ImageIcon} label="Include receipt photos" hint="Makes backups larger">
                <Switch
                  value={s.backupIncludeAttachments}
                  onChange={(backupIncludeAttachments) => s.set({ backupIncludeAttachments })}
                  label="Include receipt photos"
                />
              </Row>
            </Section>
            <Text variant="caption" tone="muted" className="-mt-3 mb-6 px-6">
              Only you can open your backups, but they aren&apos;t end-to-end encrypted. FairShare keeps your last 10, one a day
              for the last 7 days, and any you pin.
            </Text>

            <Section title="Your backups">
              {list === null ? (
                <View className="px-4 py-3.5">
                  <Text variant="caption" tone="muted">
                    {failed ? "Your backups couldn't be loaded. Check your connection." : "Loading…"}
                  </Text>
                </View>
              ) : list.length === 0 ? (
                <View className="px-4 py-3.5">
                  <Text variant="caption" tone="muted">
                    No backups yet.
                  </Text>
                </View>
              ) : (
                list.map((b) => (
                  <View key={b.id} className="px-4 py-3.5" testID={`backup-${b.id}`}>
                    <View className="flex-row items-center gap-1.5">
                      <Text weight="medium">{when(b.createdAt)}</Text>
                      {b.pinned ? <Icon icon={Pin} size={13} tone="primary" /> : null}
                    </View>
                    <Text variant="caption" tone="muted" className="mt-0.5">
                      {[b.deviceName, b.kind === "auto" ? "Automatic" : "Manual", formatBytes(b.sizeBytes), countsLine(b.counts)].join(", ")}
                    </Text>
                    <View className="mt-2.5 flex-row flex-wrap gap-2">
                      <Button
                        label="Restore"
                        size="sm"
                        variant="outline"
                        icon={RotateCcw}
                        loading={busy === `r:${b.id}`}
                        disabled={!!busy}
                        onPress={() =>
                          void run(`r:${b.id}`, async () => {
                            setMode("merge");
                            setPlan(await planRestore(b.id));
                          })
                        }
                      />
                      <Button
                        label={b.pinned ? "Unpin" : "Pin"}
                        size="sm"
                        variant="ghost"
                        icon={b.pinned ? PinOff : Pin}
                        disabled={!!busy}
                        onPress={() =>
                          void run(`p:${b.id}`, () => setBackupPinned(b.id, !b.pinned), b.pinned ? "Unpinned" : "Pinned, so it's kept")
                        }
                      />
                      <Button label="Delete" size="sm" variant="ghost" icon={Trash2} disabled={!!busy} onPress={() => setDeleting(b)} />
                    </View>
                  </View>
                ))
              )}
            </Section>
          </>
        )}
      </Screen>

      <ConfirmDialog
        open={!!plan}
        title="Restore this backup?"
        body={
          plan
            ? `From ${plan.file.deviceName}, ${when(plan.file.createdAt)}. The backup has ${plan.preview.friends} friends, ${plan.preview.groups} groups and ${
                plan.preview.transactions + plan.preview.expenses
              } entries. This phone has ${plan.current.friends} friends, ${plan.current.groups} groups and ${
                plan.current.transactions + plan.current.expenses
              } entries now.`
            : undefined
        }
        confirmLabel={mode === "replace" ? "Replace my data" : "Merge"}
        danger={mode === "replace"}
        onCancel={() => setPlan(null)}
        onConfirm={() => {
          const p = plan;
          if (!p) return;
          void run(
            "apply",
            async () => {
              await applyRestore(p, mode);
              setPlan(null);
            },
            "Restored",
          );
        }}
      >
        <View className="gap-2">
          <Segmented<"merge" | "replace">
            value={mode}
            onChange={setMode}
            options={[
              { value: "merge", label: "Merge" },
              { value: "replace", label: "Replace" },
            ]}
          />
          <Text variant="caption" tone="muted">
            {mode === "merge"
              ? `Adds what's missing and keeps the newer version of anything in both${plan?.preview.conflicts ? ` (${plan.preview.conflicts} in both)` : ""}.`
              : "Everything on this phone is replaced by the backup."}{" "}
            A safety copy of what&apos;s here now is kept first, under Account.
          </Text>
        </View>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!deleting}
        title="Delete this backup?"
        body={deleting ? `The backup from ${when(deleting.createdAt)} is removed from your account. This can't be undone.` : undefined}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const d = deleting;
          setDeleting(null);
          if (d) void run(`d:${d.id}`, () => deleteBackup(d.id), "Backup deleted");
        }}
      />
    </View>
  );
}
