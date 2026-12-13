import { create } from 'zustand';

/** Sync status for the UI. Kept apart from the controller so screens can read it without loading sync. */
export type SyncState = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

interface SyncStore {
  state: SyncState;
  pending: number;
  failed: number;
  lastSyncedAt: number | null;
  lastError: string | null;
  /** The account the synced data on this device belongs to, when it is not the one signed in. */
  otherAccount: string | null;
}

export const useSync = create<SyncStore>(() => ({
  state: 'off',
  pending: 0,
  failed: 0,
  lastSyncedAt: null,
  lastError: null,
  otherAccount: null,
}));
