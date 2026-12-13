import { router } from "expo-router";
import {
  Cloud,
  CloudOff,
  HardDrive,
  RefreshCw,
  TriangleAlert,
} from "lucide-react-native";
import { useSync, type SyncState } from "@/sync/status";
import { IconButton } from "./Button";

const LOOK: Record<
  SyncState,
  { icon: typeof Cloud; label: string; tone?: "debt" }
> = {
  off: {
    icon: HardDrive,
    label:
      "Your data is stored on this device. Sign in to back it up and sync.",
  },
  idle: { icon: Cloud, label: "Synced. Your data is backed up." },
  syncing: { icon: RefreshCw, label: "Syncing your changes" },
  offline: {
    icon: CloudOff,
    label: "Offline. Changes will sync when you are back online.",
  },
  error: { icon: TriangleAlert, label: "Sync needs attention", tone: "debt" },
};

/** Where your data lives, in the top bar of each tab. Opens the account page. */
export function SyncButton() {
  const state = useSync((s) => s.state);
  const look = LOOK[state];
  return (
    <IconButton
      icon={look.icon}
      label={look.label}
      {...(look.tone ? { tone: look.tone } : { tone: "muted-fg" as const })}
      onPress={() => router.push("/account")}
      testID="sync-status"
    />
  );
}
