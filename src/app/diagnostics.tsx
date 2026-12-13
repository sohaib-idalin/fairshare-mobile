import { useEffect, useState } from "react";
import { View } from "react-native";
import Constants from "expo-constants";
import { Directory, File, Paths } from "expo-file-system";
import { TopBar } from "@/ui/TopBar";
import { Screen } from "@/ui/Screen";
import { ListGroup } from "@/ui/Card";
import { Text } from "@/ui/Text";
import { cn } from "@/ui/cn";
import { store } from "@/data/store";
import { useSync } from "@/sync/status";
import { relativeTime } from "@/lib/dates";
import { formatBytes } from "@/lib/bytes";

const TABLES = [
  ["friends", "Friends"],
  ["friendTransactions", "Payments with friends"],
  ["groups", "Groups"],
  ["groupMembers", "Group members"],
  ["expenses", "Expenses"],
  ["comments", "Comments"],
  ["attachments", "Receipts"],
  ["activity", "Activity"],
  ["customCategories", "Your categories"],
  ["expenseTemplates", "Templates"],
  ["editHistory", "Edit history"],
  ["outbox", "Changes waiting to sync"],
] as const;

type Info = {
  dbBytes: number;
  receiptBytes: number;
  receiptFiles: number;
  free: number;
  total: number;
  tables: { label: string; rows: number }[];
};

function fileSize(f: File): number {
  try {
    return f.exists ? (f.size ?? 0) : 0;
  } catch {
    return 0;
  }
}

/** Sizes of the database (with its journal) and the receipts folder, and row counts. */
async function measure(): Promise<Info> {
  const s = store();
  const dbBytes = ["fairshare.db", "fairshare.db-wal", "fairshare.db-shm"]
    .map((n) => fileSize(new File(Paths.document, "SQLite", n)))
    .reduce((a, b) => a + b, 0);
  let receiptBytes = 0;
  let receiptFiles = 0;
  try {
    const folder = new Directory(Paths.document, "attachments");
    if (folder.exists) {
      for (const item of folder.list()) {
        if (item instanceof File) {
          receiptFiles += 1;
          receiptBytes += fileSize(item);
        }
      }
    }
  } catch {
    /* an unreadable folder just shows as empty */
  }
  const tables = await Promise.all(
    TABLES.map(async ([key, label]) => ({
      label,
      rows: await s[key].count(),
    })),
  );
  let free = 0;
  let total = 0;
  try {
    free = Paths.availableDiskSpace;
    total = Paths.totalDiskSpace;
  } catch {
    /* not every phone reports it */
  }
  return { dbBytes, receiptBytes, receiptFiles, free, total, tables };
}

function Line({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View className="min-h-12 flex-row items-center justify-between gap-3 px-4 py-2.5" testID={testID}>
      <Text weight="normal" className="shrink">
        {label}
      </Text>
      <Text weight="medium" tabular tone="muted">
        {value}
      </Text>
    </View>
  );
}

/** What FairShare stores on this phone and how full the phone is, to explain slowness or space warnings. */
export default function DiagnosticsScreen() {
  const [info, setInfo] = useState<Info | null>(null);
  const sync = useSync();
  useEffect(() => {
    let alive = true;
    void measure().then((i) => alive && setInfo(i));
    return () => {
      alive = false;
    };
  }, []);

  const used = info ? info.dbBytes + info.receiptBytes : 0;
  const lowSpace = info && info.total > 0 && info.free / info.total < 0.05;

  return (
    <View className="flex-1 bg-bg" testID="diagnostics-screen">
      <TopBar back title="Diagnostics" subtitle="What FairShare keeps on this phone" />
      <Screen className="gap-5 px-5 pt-2" bottomSpace={32}>
        {!info ? (
          <Text tone="muted">Measuring…</Text>
        ) : (
          <>
            <View>
              <View className="mb-2 flex-row items-baseline justify-between">
                <Text variant="title">FairShare uses {formatBytes(used)}</Text>
                {info.total > 0 ? (
                  <Text variant="label" weight="normal" tone="muted">
                    {formatBytes(info.free)} free
                  </Text>
                ) : null}
              </View>
              {info.total > 0 ? (
                <View className="h-2 overflow-hidden rounded-full bg-muted">
                  <View
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(100, Math.max(1, ((info.total - info.free) / info.total) * 100))}%` }}
                  />
                </View>
              ) : null}
              <View
                className={cn(
                  "mt-3 rounded-lg border p-3",
                  lowSpace ? "border-debt/30 bg-debt/10" : "border-border/60 bg-surface",
                )}
              >
                <Text variant="label" weight="normal" tone={lowSpace ? "debt" : "muted"}>
                  {lowSpace
                    ? "Your phone is almost full. Android may stop FairShare saving new receipts. Export a backup and free some space."
                    : "Your data is kept in the app's own storage. Uninstalling FairShare or clearing its storage deletes it, so export a backup now and then."}
                </Text>
              </View>
            </View>

            <View>
              <Text variant="label" weight="semibold" tone="muted" className="mb-1.5 px-1">
                Storage
              </Text>
              <ListGroup>
              <Line label="Database" value={formatBytes(info.dbBytes)} testID="diag-db" />
              <Line
                label={`Receipts (${info.receiptFiles} ${info.receiptFiles === 1 ? "file" : "files"})`}
                value={formatBytes(info.receiptBytes)}
              />
              </ListGroup>
            </View>

            <View>
              <Text variant="label" weight="semibold" tone="muted" className="mb-1.5 px-1">
                Saved items
              </Text>
              <ListGroup>
              {info.tables.map((t) => (
                <Line key={t.label} label={t.label} value={t.rows.toLocaleString()} />
              ))}
              </ListGroup>
            </View>

            <View>
              <Text variant="label" weight="semibold" tone="muted" className="mb-1.5 px-1">
                App
              </Text>
              <ListGroup>
              <Line label="Version" value={Constants.expoConfig?.version ?? "2.0.0"} />
              <Line
                label="Sync"
                value={
                  sync.state === "off"
                    ? "Not signed in"
                    : sync.lastSyncedAt
                      ? `Last synced ${relativeTime(sync.lastSyncedAt)}`
                      : "Not synced yet"
                }
              />
              {sync.pending > 0 ? <Line label="Waiting to sync" value={String(sync.pending)} /> : null}
              </ListGroup>
            </View>
          </>
        )}
      </Screen>
    </View>
  );
}
