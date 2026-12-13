/** Server entity names, as fs_push / fs_pull use them. */
export type Entity =
  | 'private_friend'
  | 'private_txn'
  | 'pair'
  | 'pair_txn'
  | 'group'
  | 'member'
  | 'expense'
  | 'comment';

/** Parents before children, so a batch never references a row the server lacks. */
export const ENTITY_ORDER: Entity[] = [
  'private_friend',
  'pair',
  'group',
  'member',
  'private_txn',
  'pair_txn',
  'expense',
  'comment',
];

/** A row as the server stores it (snake_case JSON). */
export type WireRow = Record<string, unknown> & {
  id: string;
  updated_at: number;
  rev: number;
  deleted_at: string | null;
  server_updated_at?: string;
};

/** One outbox operation sent to fs_push. `base` is the server stamp the edit was made on. */
export interface PushOp {
  entity: Entity;
  id: string;
  base: string | null;
  row: WireRow;
}

export type PushResult =
  | { entity: Entity; id: string; status: 'applied' | 'rejected'; row: WireRow }
  | { entity: Entity; id: string; status: 'error'; code: string; error: string };

export interface PullResult {
  cursor: string;
  uid: string;
  more: boolean;
  memberships: { pairs: string[]; groups: string[] };
  [entity: string]: unknown;
}

/** What the sync engine needs from the server; Supabase in the app, a fake in tests. */
export interface SyncTransport {
  push(ops: PushOp[]): Promise<PushResult[]>;
  pull(since: string | null): Promise<PullResult>;
}

/**
 * A row whose last push failed. Present only while there is a problem; the
 * queue itself is every synced row with `updatedAt !== syncedUpdatedAt`.
 */
export interface OutboxEntry {
  key: string; // `${entity}:${id}`
  entity: Entity;
  id: string;
  status: 'retrying' | 'failed';
  attempts: number;
  code: string;
  error: string;
  nextAttemptAt: number;
  updatedAt: number; // the row version that failed
}

export interface SafetyExport {
  id: string;
  createdAt: number;
  reason: string;
  json: string;
}
