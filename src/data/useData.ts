import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { db } from './db';
import type { Expense, Friend, FriendTransaction, Group, GroupMember } from '@/domain/types';

export interface AppData {
  friends: Friend[];
  transactions: FriendTransaction[];
  groups: Group[];
  members: GroupMember[];
  expenses: Expense[];
}

let snapshot: AppData | undefined;
let version = 0;
let snapshotVersion = -1;
db.subscribe(() => {
  version++;
});

function readSnapshot(): AppData | undefined {
  if (!db.isOpen) return undefined;
  if (snapshotVersion !== version || !snapshot) {
    snapshot = {
      friends: [...db.friends.rows.values()],
      transactions: [...db.friendTransactions.rows.values()],
      groups: [...db.groups.rows.values()],
      members: [...db.groupMembers.rows.values()],
      expenses: [...db.expenses.rows.values()],
    };
    snapshotVersion = version;
  }
  return snapshot;
}

/**
 * The whole local store, kept current. Datasets are small (one person's
 * ledger), so deriving everything in memory is simplest and fast.
 * Returns undefined until the store has loaded (first paint).
 *
 * The rows are the store's own objects: treat them as read-only.
 */
export function useAppData(): AppData | undefined {
  return useSyncExternalStore((cb) => db.subscribe(cb), readSnapshot, readSnapshot);
}

/**
 * Re-run an async query whenever the store changes, like Dexie's useLiveQuery.
 * Returns undefined until the first result arrives.
 */
export function useLiveQuery<T>(query: () => Promise<T> | T, deps: unknown[]): T | undefined {
  const key = JSON.stringify(deps);
  const [state, setState] = useState<{ key: string; value: T | undefined }>({ key: '', value: undefined });
  const latest = useRef(query);
  useEffect(() => {
    latest.current = query;
  });
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const value = await latest.current();
      if (alive) setState({ key, value });
    };
    void refresh();
    const unsub = db.subscribe(() => void refresh());
    return () => {
      alive = false;
      unsub();
    };
  }, [key]);
  return state.key === key ? state.value : undefined;
}

export const EMPTY_DATA: AppData = { friends: [], transactions: [], groups: [], members: [], expenses: [] };
