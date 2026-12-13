import { db } from '@/data/db';
import { getRandomValues } from 'expo-crypto';
import { useSettings } from '@/features/settings/store';
import { buildGroupSnapshot, buildPairSnapshot, DEFAULT_PUBLIC_OPTIONS, type PublicOptions, type PublicSnapshot } from '@/sync/publicSnapshot';
import { getSupabase, CloudError, rpc } from './client';
import { publicOrigin } from './config';
import { useAuth } from './auth';

/**
 * Public read-only links (spec: Sharing → public link). The device that made a
 * link writes a sanitized snapshot after each sync; viewers read only that.
 * This is the spec's documented fallback for when no server job rebuilds
 * snapshots, so the viewer shows how old the snapshot is.
 */
export interface PublicLink {
  token: string;
  kind: 'pair' | 'group';
  refId: string;
  url: string;
  options: PublicOptions;
  updatedAt: string;
}

const HAS_LINKS = 'public.hasLinks';

function newToken(): string {
  const bytes = getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function uid(): string {
  const u = useAuth.getState().user;
  if (!u) throw new CloudError('Sign in with Google first.', 'FS_AUTH');
  return u.id;
}

async function build(kind: 'pair' | 'group', refId: string, options: PublicOptions): Promise<PublicSnapshot | null> {
  if (kind === 'pair') {
    const f = await db.friends.get(refId);
    if (!f || f.deletedAt || f.tier !== 'shared') return null;
    const txns = await db.friendTransactions.where('friendId').equals(refId).toArray();
    return buildPairSnapshot(f, txns, useSettings.getState().displayName || 'You', options);
  }
  const g = await db.groups.get(refId);
  if (!g || g.deletedAt || g.tier !== 'shared') return null;
  const members = await db.groupMembers.where('groupId').equals(refId).toArray();
  const expenses = await db.expenses.where('groupId').equals(refId).toArray();
  return buildGroupSnapshot(g, members, expenses, options);
}

type Row = { token: string; kind: 'pair' | 'group'; ref_id: string; options: PublicOptions; updated_at: string };
const toLink = (r: Row): PublicLink => ({
  token: r.token,
  kind: r.kind,
  refId: r.ref_id,
  url: `${publicOrigin()}/s/${r.token}`,
  options: { ...DEFAULT_PUBLIC_OPTIONS, ...r.options },
  updatedAt: r.updated_at,
});

export async function listPublicLinks(): Promise<PublicLink[]> {
  uid();
  const sb = await getSupabase();
  const { data, error } = await sb.from('public_snapshots').select('token, kind, ref_id, options, updated_at').eq('revoked', false);
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');
  const links = (data as Row[]).map(toLink);
  await db.meta.put({ key: HAS_LINKS, value: links.length > 0 });
  return links;
}

export async function getPublicLink(kind: 'pair' | 'group', refId: string): Promise<PublicLink | null> {
  return (await listPublicLinks()).find((l) => l.kind === kind && l.refId === refId) ?? null;
}

/** Makes or updates the link for one pair or group. Keeps the same address. */
export async function publishPublicLink(kind: 'pair' | 'group', refId: string, options: PublicOptions): Promise<PublicLink> {
  const owner = uid();
  const payload = await build(kind, refId, options);
  if (!payload) throw new CloudError('Only shared friends and groups can have a public link.', 'FS_TIER');
  const sb = await getSupabase();
  const existing = await getPublicLink(kind, refId);
  const row = { kind, ref_id: refId, owner_uid: owner, payload, options, updated_at: new Date().toISOString(), revoked: false };
  const q = existing
    ? sb.from('public_snapshots').update(row).eq('token', existing.token)
    : sb.from('public_snapshots').insert({ ...row, token: newToken() });
  const { data, error } = await q.select('token, kind, ref_id, options, updated_at').single();
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');
  await db.meta.put({ key: HAS_LINKS, value: true });
  return toLink(data);
}

/** Turning a link off deletes its snapshot, so nothing is left to read. */
export async function revokePublicLink(token: string): Promise<void> {
  uid();
  const sb = await getSupabase();
  const { error } = await sb.from('public_snapshots').delete().eq('token', token);
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');
}

export async function revokeAllPublicLinks(): Promise<number> {
  const owner = uid();
  const sb = await getSupabase();
  const { data, error } = await sb.from('public_snapshots').delete().eq('owner_uid', owner).select('token');
  if (error) throw new CloudError(error.message, error.code ?? 'UNKNOWN');
  await db.meta.put({ key: HAS_LINKS, value: false });
  return (data ?? []).length;
}

let lastRefresh = 0;
/** After a sync: rebuild this account's live snapshots (at most once a minute). */
export async function refreshPublicLinks(force = false): Promise<void> {
  if (!useAuth.getState().user) return;
  if ((await db.meta.get(HAS_LINKS))?.value === false && !force) return;
  if (!force && Date.now() - lastRefresh < 60_000) return;
  lastRefresh = Date.now();
  const sb = await getSupabase();
  for (const link of await listPublicLinks()) {
    const payload = await build(link.kind, link.refId, link.options);
    if (!payload) {
      // No longer shared from this device's point of view: take it down.
      await revokePublicLink(link.token);
      continue;
    }
    await sb.from('public_snapshots').update({ payload, updated_at: new Date().toISOString() }).eq('token', link.token);
  }
}

export interface PublicView {
  kind: 'pair' | 'group';
  payload: PublicSnapshot;
  options: PublicOptions;
  updated_at: string;
}

/** Anyone can read a snapshot by its token, signed in or not. */
export async function fetchPublicView(token: string): Promise<PublicView | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  return rpc<PublicView | null>('fs_get_public_snapshot', { p_token: token });
}
