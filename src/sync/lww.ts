/**
 * Last-writer-wins, exactly as the server's fs_lww_accept decides it (see
 * supabase/migrations/…_sync_rpc.sql). Kept here so the client can explain a
 * conflict and so tests can run a faithful fake server.
 */
export interface LwwRow {
  updated_at: number;
  rev: number;
  deleted_at: string | null;
  server_updated_at?: string | null;
  last_edited_by?: { device_id?: string } | null;
}

/** Does `incoming`, written on top of server version `base`, replace `existing`? */
export function lwwAccept(existing: LwwRow, base: string | null, incoming: LwwRow): boolean {
  if (base != null && existing.server_updated_at != null && Date.parse(base) === Date.parse(existing.server_updated_at)) {
    return true; // fast-forward: the writer had seen the latest version
  }
  const exDel = existing.deleted_at != null;
  const inDel = incoming.deleted_at != null;
  if (exDel && !inDel) return false; // delete beats edit
  if (inDel && !exDel) return true;
  if (incoming.updated_at !== existing.updated_at) return incoming.updated_at > existing.updated_at;
  if (incoming.rev !== existing.rev) return incoming.rev > existing.rev;
  return (incoming.last_edited_by?.device_id ?? '') > (existing.last_edited_by?.device_id ?? '');
}
