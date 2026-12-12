import type { PullResult, PushOp, PushResult, SyncTransport } from '@/sync/types';
import { rpc } from './client';

/** The sync engine's transport over Supabase RPC (fs_push / fs_pull). */
export const supabaseTransport: SyncTransport = {
  push: (ops: PushOp[]) => rpc<PushResult[]>('fs_push', { p_ops: ops }),
  pull: (since: string | null) => rpc<PullResult>('fs_pull', { p_since: since }),
};
