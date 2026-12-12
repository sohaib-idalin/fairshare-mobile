import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { db } from './db';
import { subscribe, type TableName } from './changes';
import type { Expense, Friend, FriendTransaction, Group, GroupMember } from '@/domain/types';

export interface AppData {
  friends: Friend[];
  transactions: FriendTransaction[];
  groups: Group[];
  members: GroupMember[];
  expenses: Expense[];
}

const APP_TABLES: TableName[] = ['friends', 'friendTransactions', 'groups', 'groupMembers', 'expenses'];

function readAppData(): AppData {
  return {
    friends: db.friends.allSync(),
    transactions: db.friendTransactions.allSync(),
    groups: db.groups.allSync(),
    members: db.groupMembers.allSync(),
    expenses: db.expenses.allSync(),
  };
}

/**
 * Keeps one snapshot of the five main tables and replaces it only when one of
 * them changes. Every screen derives what it shows from this snapshot with the
 * pure selectors in select.ts, as the web app does. The data is small (one
 * person's expenses), so reading it whole is fast and keeps screens simple.
 */
let snapshot: AppData | null = null;
const appListeners = new Set<() => void>();
let unsubscribeBus: (() => void) | null = null;

function ensureBus() {
  if (unsubscribeBus) return;
  unsubscribeBus = subscribe((tables) => {
    if (!APP_TABLES.some((t) => tables.has(t))) return;
    snapshot = null;
    for (const l of appListeners) l();
  });
}

function getAppData(): AppData {
  if (!snapshot) snapshot = readAppData();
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
  for (const l of appListeners) l();
}

/**
 * A live read of anything else: runs `read` now and again whenever one of
 * `tables` changes. `read` must be synchronous (the store's *Sync methods).
 * `key` names what is read (say, the expense id), so a new key reads again.
 */
export function useLiveRead<T>(read: () => T, tables: TableName[], key: string): T {
  const [state, setState] = useState(() => ({ key, value: read() }));
  const onChange = useEffectEvent((changed: Set<TableName>) => {
    if (tables.some((t) => changed.has(t))) setState({ key, value: read() });
  });
  useEffect(() => subscribe((changed) => onChange(changed)), [key]);
  if (state.key !== key) {
    const next = { key, value: read() };
    setState(next);
    return next.value;
  }
  return state.value;
}

export const EMPTY_DATA: AppData = { friends: [], transactions: [], groups: [], members: [], expenses: [] };
