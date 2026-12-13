import { AppState } from 'react-native';
import { subscribe, type TableName } from '@/data/changes';
import { useSync } from './status';
import { db } from '@/data/db';
import { getDeviceId } from '@/domain/ids';
import { useSettings } from '@/features/settings/store';
import { onAuthChange, useAuth, type CloudUser } from '@/cloud/auth';
import { getSupabase, isNetworkError } from '@/cloud/client';
import { supabaseTransport } from '@/cloud/transport';
import { collectPending, pull, push } from './engine';
import { backoffMs, describeSyncError } from './backoff';
import type { WireContext } from './wire';

/**
 * Runs sync for the signed-in account: after local edits (debounced), when a
 * Realtime change arrives, when the app comes back into view, and every
 * minute while open. One cycle at a time; failures back off.
 */

export { useSync, type SyncState } from './status';

const OWNER_KEY = 'sync.owner';
const PUSH_DEBOUNCE_MS = 1500;
const PULL_DEBOUNCE_MS = 800;
const PERIODIC_MS = 60_000;

let user: CloudUser | null = null;
let running = false;
let rerun: 'push' | 'full' | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;
/** Bumped on every stop(), so a cycle that outlives its account gives up. */
let generation = 0;
const teardown: (() => void)[] = [];

function ctx(): WireContext {
  return { uid: user!.id, deviceId: getDeviceId(), displayName: useSettings.getState().displayName || user!.name || 'You' };
}

async function refreshCounts(): Promise<void> {
  if (!user) return;
  const pending = (await collectPending(db, ctx(), Number.POSITIVE_INFINITY)).length;
  const failed = await db.outbox.where('status').equals('failed').count();
  useSync.setState({ pending, failed });
}

/** Asks for a sync soon. `push` only sends local edits; `full` also pulls. */
export function requestSync(kind: 'push' | 'full' = 'full', delay = kind === 'push' ? PUSH_DEBOUNCE_MS : PULL_DEBOUNCE_MS): void {
  if (!user || useSync.getState().otherAccount) return;
  // With auto-sync off, only "Sync now" runs a cycle.
  if (!useSettings.getState().autoSync) return void refreshCounts();
  if (running) {
    rerun = rerun === 'full' || kind === 'full' ? 'full' : 'push';
    return;
  }
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void cycle(kind), delay);
}

/** Runs a full sync now and resolves when it is done (for "Sync now"). */
export async function syncNow(): Promise<void> {
  if (timer) clearTimeout(timer);
  // A cycle already running may have started before the change we care about.
  while (inFlight) await inFlight;
  await cycle('full');
}

let inFlight: Promise<void> | null = null;

function cycle(kind: 'push' | 'full'): Promise<void> {
  if (!user || running) return inFlight ?? Promise.resolve();
  const p = runCycle(kind).finally(() => {
    if (inFlight === p) inFlight = null;
  });
  inFlight = p;
  return p;
}

async function runCycle(kind: 'push' | 'full'): Promise<void> {
  if (!user || running || useSync.getState().otherAccount) return;
  running = true;
  useSync.setState({ state: 'syncing' });
  // One account for the whole cycle, even if someone signs out halfway.
  const c = ctx();
  const gen = generation;
  const stale = () => gen !== generation;
  try {
    await push(db, supabaseTransport, c);
    if (kind === 'full' && !stale()) {
      await pull(db, supabaseTransport, c);
      // A pull can bring rows that need nothing, but a rejected push may have
      // left edits made meanwhile: one more push settles them.
      if (!stale()) await push(db, supabaseTransport, c);
    }
    if (stale()) return;
    failures = 0;
    const failed = await db.outbox.where('status').equals('failed').count();
    useSync.setState({ state: failed ? 'error' : 'idle', lastSyncedAt: Date.now(), lastError: failed ? 'Some changes could not be saved.' : null });
    // A cloud backup on the schedule set in Settings, only when something changed.
    // Public links show what this phone last sent; rebuild them (at most once a minute).
    if (!failed) void import('@/cloud/publicLinks').then((m) => m.refreshPublicLinks()).catch(() => undefined);
    if (!failed) void import('@/cloud/backup').then((m) => m.maybeAutoBackup()).catch(() => undefined);
  } catch (e) {
    if (stale()) return;
    failures++;
    const offline = isNetworkError(e);
    useSync.setState({
      state: offline ? 'offline' : 'error',
      lastError: offline ? null : describeSyncError(e instanceof Error ? e.message : String(e)),
    });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void cycle('full'), backoffMs(failures));
  } finally {
    running = false;
    await refreshCounts();
    if (rerun) {
      const k = rerun;
      rerun = null;
      requestSync(k);
    }
  }
}

async function start(u: CloudUser): Promise<void> {
  const gen = generation;
  const owner = (await db.meta.get(OWNER_KEY))?.value as string | undefined;
  const hasSynced = (await db.friends.filter((f) => f.tier !== 'local').count()) + (await db.groups.filter((g) => g.tier !== 'local').count());
  if (owner && owner !== u.id && hasSynced > 0) {
    // This device holds another account's synced data: never mix accounts.
    useSync.setState({ state: 'error', otherAccount: owner, lastError: 'This device has data synced with another account.' });
    return;
  }
  if (gen !== generation) return; // signed out meanwhile
  // Only now does sync act for this account: until the check above passes,
  // nothing may push this device's data to it.
  user = u;
  await db.meta.put({ key: OWNER_KEY, value: u.id });
  useSync.setState({ state: 'idle', otherAccount: null, lastError: null });

  // Others see this name in invites and notifications.
  const pushName = (name: string) => void import('@/cloud/profile').then((m) => m.syncProfileName(name)).catch(() => undefined);
  pushName(useSettings.getState().displayName);
  teardown.push(useSettings.subscribe((s, prev) => s.displayName !== prev.displayName && pushName(s.displayName)));
  teardown.push(useSettings.subscribe((s, prev) => s.autoSync && !prev.autoSync && requestSync('full', 0)));

  // Any edit to synced data asks for a push. Sync's own bookkeeping doesn't.
  const DATA: TableName[] = ['friends', 'friendTransactions', 'groups', 'groupMembers', 'expenses', 'comments'];
  teardown.push(subscribe((tables) => DATA.some((t) => tables.has(t)) && requestSync('push')));

  // Coming back to the app pulls; while it's open, pull every minute.
  let appState = AppState.currentState;
  const sub = AppState.addEventListener('change', (next) => {
    if (next === 'active' && appState !== 'active') requestSync('full', 0);
    appState = next;
  });
  teardown.push(() => sub.remove());
  const every = setInterval(() => AppState.currentState === 'active' && requestSync('full', 0), PERIODIC_MS);
  teardown.push(() => clearInterval(every));

  // Realtime is only a nudge to pull; RLS decides which change events we get.
  try {
    const sb = await getSupabase();
    const channel = sb.channel(`fs-sync-${u.id}`);
    for (const table of ['private_friends', 'private_friend_transactions', 'pairs', 'pair_transactions', 'groups', 'group_members', 'expenses', 'expense_comments']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => requestSync('full'));
    }
    channel.subscribe();
    teardown.push(() => void sb.removeChannel(channel));
  } catch {
    /* Realtime is best-effort; the periodic pull covers it. */
  }
  requestSync('full', 0);
}

function stop(): void {
  generation++;
  for (const fn of teardown.splice(0)) fn();
  if (timer) clearTimeout(timer);
  timer = null;
  user = null;
  useSync.setState({ state: 'off', pending: 0, failed: 0, otherAccount: null });
}

/** Wires sync to sign-in. Call once at startup. */
export function initSync(): void {
  onAuthChange((u) => {
    stop();
    if (u) void start(u);
  });
  const current = useAuth.getState().user;
  if (current) void start(current);
}

/** Restart after the person resolved an account mismatch. */
export async function restartSync(): Promise<void> {
  const u = useAuth.getState().user;
  stop();
  if (u) await start(u);
}

/** Drop a change the server refused, and take the server's version back. */
export async function discardFailedChange(key: string): Promise<void> {
  const entry = await db.outbox.get(key);
  if (!entry || !user || useSync.getState().otherAccount) return;
  await db.outbox.delete(key);
  const tables = { private_friend: 'friends', pair: 'friends', private_txn: 'friendTransactions', pair_txn: 'friendTransactions', group: 'groups', member: 'groupMembers', expense: 'expenses', comment: 'comments' } as const;
  const table = db.table(tables[entry.entity]);
  const row = (await table.get(entry.id)) as { updatedAt: number } | undefined;
  // Mark it as in sync, then pull everything again: the server's version wins.
  if (row) await table.put({ ...row, syncedUpdatedAt: row.updatedAt });
  await db.meta.delete(`sync.cursor:${user.id}`);
  await syncNow();
}
