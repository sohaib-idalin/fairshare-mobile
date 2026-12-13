import type { BackupSchedule } from '@/features/settings/store';

/** Spec: Backup & restore §4 (schedule) and §5 (retention). Pure, so it is tested alone. */
export const SCHEDULE_MS: Record<BackupSchedule, number | null> = {
  hourly: 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  manual: null,
};

export const SCHEDULE_LABEL: Record<BackupSchedule, string> = {
  hourly: 'Every hour',
  daily: 'Every day',
  weekly: 'Every 7 days',
  manual: 'Only when I tap Back up now',
};

/** An automatic backup runs at most once per interval, and only if something changed. */
export function isBackupDue(schedule: BackupSchedule, lastAt: number | null, now: number, changed: boolean): boolean {
  const every = SCHEDULE_MS[schedule];
  if (every == null || !changed) return false;
  return lastAt == null || now - lastAt >= every;
}

export interface BackupEntry {
  id: string;
  createdAt: number;
  pinned: boolean;
}

export const KEEP_LATEST = 10;
export const KEEP_DAILY_DAYS = 7;

/**
 * Which backups to delete: keep the newest 10, the newest of each of the last
 * 7 days (by local calendar day), and every pinned one.
 */
export function backupsToPrune(list: BackupEntry[], now: number): string[] {
  const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
  const keep = new Set<string>();
  for (const b of sorted.slice(0, KEEP_LATEST)) keep.add(b.id);
  for (const b of sorted) if (b.pinned) keep.add(b.id);
  const dayKey = (ms: number) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  };
  const today = new Date(now);
  const days = new Set<string>();
  for (let i = 0; i < KEEP_DAILY_DAYS; i++) {
    days.add(dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i).getTime()));
  }
  const seenDay = new Set<string>();
  for (const b of sorted) {
    const k = dayKey(b.createdAt);
    if (days.has(k) && !seenDay.has(k)) {
      seenDay.add(k);
      keep.add(b.id);
    }
  }
  return sorted.filter((b) => !keep.has(b.id)).map((b) => b.id);
}

/** Cheap "did anything change" check: counts and the newest edit time per table. */
export function fingerprint(tables: Record<string, { count: number; newest: number }>): string {
  return Object.keys(tables)
    .sort()
    .map((k) => `${k}:${tables[k]!.count}:${tables[k]!.newest}`)
    .join('|');
}
