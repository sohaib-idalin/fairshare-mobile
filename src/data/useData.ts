import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { db } from './db';
import { changeVersion, subscribe, type TableName } from './changes';
import type { Expense, Friend, FriendTransaction, Group, GroupMember } from '@/domain/types';

export interface AppData {
  friends: Friend[];
  transactions: FriendTransaction[];
  groups: Group[];
  members: GroupMember[];
  expenses: Expense[];
}

const APP_TABLES: TableName[] = ['friends', 'friendTransactions', 'groups', 'groupMembers', 'expenses'];

const READERS = {
  friends: () => db.friends.allSync(),
  transactions: () => db.friendTransactions.allSync(),
  groups: () => db.groups.allSync(),
  members: () => db.groupMembers.allSync(),
  expenses: () => db.expenses.allSync(),
} satisfies { [K in keyof AppData]: () => AppData[K] };

const KEY_OF: Partial<Record<TableName, keyof AppData>> = {
  friends: 'friends',
  friendTransactions: 'transactions',
  groups: 'groups',
  groupMembers: 'members',
  expenses: 'expenses',
};

function readAppData(): AppData {
  return {
    friends: READERS.friends(),
    transactions: READERS.transactions(),
    groups: READERS.groups(),
    members: READERS.members(),
    expenses: READERS.expenses(),
  };
}

/**
 * Keeps one snapshot of the five main tables and replaces it only when one of
 * them changes. Every screen derives what it shows from this snapshot with the
 * pure selectors in select.ts, as the web app does. The data is small (one
 * person's expenses), so reading it whole is fast and keeps screens simple.
 */
let snapshot: AppData | null = null;
// Tables changed since the last read. Only these are read again, so a new
// expense doesn't re-read every friend and transaction, and the lists that
// didn't change keep their identity (memoised work on them is reused).
const stale = new Set<keyof AppData>();
const appListeners = new Set<() => void>();
let unsubscribeBus: (() => void) | null = null;

function ensureBus() {
  if (unsubscribeBus) return;
  unsubscribeBus = subscribe((tables) => {
    if (!APP_TABLES.some((t) => tables.has(t))) return;
    for (const t of tables) {
      const k = KEY_OF[t];
      if (k) stale.add(k);
    }
    for (const l of appListeners) l();
  });
}

function getAppData(): AppData {
  if (!snapshot) {
    snapshot = readAppData();
    stale.clear();
  } else if (stale.size) {
    const next = { ...snapshot };
    for (const k of stale) (next as Record<keyof AppData, unknown>)[k] = READERS[k]();
    stale.clear();
    snapshot = next;
  }
  return snapshot;
}

function subscribeApp(l: () => void) {
  ensureBus();
  appListeners.add(l);
  return () => {
    appListeners.delete(l);
  };
}

export function useAppData(): AppData {
  return useSyncExternalStore(subscribeApp, getAppData, getAppData);
}

/** Drop the cached snapshot (after switching databases in tests, or a reset). */
export function invalidateAppData(): void {
  snapshot = null;
  stale.clear();
  for (const l of appListeners) l();
}

/**
 * A live read of anything else: runs `read` now and again whenever one of
 * `tables` changes. `read` must be synchronous (the store's *Sync methods).
 * `key` names what is read (say, the expense id), so a new key reads again.
 * While `paused` (a tab that isn't on screen), changes are only noted, and
 * the read runs once when it's unpaused.
 */
export function useLiveRead<T>(read: () => T, tables: TableName[], key: string, paused = false): T {
  const [state, setState] = useState(() => ({ key, value: read(), version: changeVersion(tables), stale: false }));
  const onChange = useEffectEvent((changed: Set<TableName>) => {
    if (!tables.some((t) => changed.has(t))) return;
    if (paused) setState((s) => (s.stale ? s : { ...s, stale: true }));
    else setState({ key, value: read(), version: changeVersion(tables), stale: false });
  });
  const catchUp = useEffectEvent(() => {
    // A change can land between the first read and the subscription below
    // (the first sync, while a tab is built in the background). Read again
    // only if one did.
    if (changeVersion(tables) !== state.version) setState({ key, value: read(), version: changeVersion(tables), stale: false });
  });
  useEffect(() => {
    const unsubscribe = subscribe((changed) => onChange(changed));
    queueMicrotask(() => catchUp());
    return unsubscribe;
  }, [key]);
  const refresh = useEffectEvent(() => setState({ key, value: read(), version: changeVersion(tables), stale: false }));
  // On unpausing, or when a change arrived while paused.
  useEffect(() => {
    if (!paused && state.stale) queueMicrotask(() => refresh());
  }, [paused, state.stale]);
  if (state.key !== key) {
    const next = { key, value: read(), version: changeVersion(tables), stale: false };
    setState(next);
    return next.value;
  }
  return state.value;
}

export const EMPTY_DATA: AppData = { friends: [], transactions: [], groups: [], members: [], expenses: [] };
