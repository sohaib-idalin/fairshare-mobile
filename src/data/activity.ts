import { db } from './db';
import { uuidv7 } from '@/domain/ids';
import type { ActivityEntry, ActivityKind } from '@/domain/types';

const SEEN_KEY = 'fairshare.activity.lastSeen';
/** Keep the feed bounded — single-player, on-device. */
const MAX_ENTRIES = 500;

export interface ActivityInput {
  kind: ActivityKind;
  title: string;
  subtitle?: string;
  amountMinor?: number;
  currency?: string;
  link?: string;
}

/** Append a local activity entry (fire-and-forget from repositories). */
export async function logActivity(input: ActivityInput): Promise<void> {
  const entry: ActivityEntry = {
    id: uuidv7(),
    ts: Date.now(),
    kind: input.kind,
    title: input.title,
    ...(input.subtitle ? { subtitle: input.subtitle } : {}),
    ...(input.amountMinor != null ? { amountMinor: input.amountMinor } : {}),
    ...(input.currency ? { currency: input.currency } : {}),
    ...(input.link ? { link: input.link } : {}),
  };
  await db.activity.add(entry);
  // Trim oldest beyond the cap.
  const count = await db.activity.count();
  if (count > MAX_ENTRIES) {
    const old = await db.activity.orderBy('ts').limit(count - MAX_ENTRIES).primaryKeys();
    if (old.length) await db.activity.bulkDelete(old);
  }
}

/** When the user last opened the activity list (kept in the meta table). */
export function getLastSeen(): number {
  try {
    const row = db.meta.getSync(SEEN_KEY);
    return typeof row?.value === 'number' ? row.value : 0;
  } catch {
    return 0;
  }
}

export function markActivitySeen(): void {
  try {
    db.meta.putSync({ key: SEEN_KEY, value: Date.now() });
  } catch {
    /* ignore */
  }
}
