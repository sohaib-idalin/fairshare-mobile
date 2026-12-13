import { lwwAccept } from '../lww';
import { ENTITY_ORDER, type Entity, type PullResult, type PushOp, type PushResult, type SyncTransport, type WireRow } from '../types';

/**
 * An in-memory stand-in for the Supabase sync RPCs, for engine tests. It
 * follows the same rules as fs_push / fs_pull (LWW, server-owned columns,
 * per-user visibility, money checks); the real SQL is tested separately in
 * supabase/tests. Test-only: nothing in the app imports this file.
 */
export class FakeServer {
  rows: Record<Entity, Map<string, WireRow>> = Object.fromEntries(
    ENTITY_ORDER.map((e) => [e, new Map<string, WireRow>()]),
  ) as Record<Entity, Map<string, WireRow>>;
  private clock = Date.parse('2026-12-11T10:00:00.000Z');
  /** When set, the next push throws like a dropped connection. */
  offline = false;
  /** Rows per entity per pull, like fs_pull's p_limit (unlimited when unset). */
  pageLimit: number | null = null;

  private stamp(): string {
    this.clock += 1;
    return new Date(this.clock).toISOString();
  }

  transport(uid: string): SyncTransport {
    return {
      push: (ops) => {
        if (this.offline) return Promise.reject(new Error('Failed to fetch'));
        return Promise.resolve(ops.map((op) => this.apply(uid, op)));
      },
      pull: (since) => {
        if (this.offline) return Promise.reject(new Error('Failed to fetch'));
        return Promise.resolve(this.pull(uid, since));
      },
    };
  }

  private canSee(uid: string, entity: Entity, r: WireRow): boolean {
    switch (entity) {
      case 'private_friend':
        return r.owner_uid === uid;
      case 'private_txn':
        return this.rows.private_friend.get(String(r.friend_id))?.owner_uid === uid;
      case 'pair':
        return r.member_a_uid === uid || r.member_b_uid === uid;
      case 'pair_txn': {
        const p = this.rows.pair.get(String(r.pair_id));
        return !!p && this.canSee(uid, 'pair', p);
      }
      case 'group':
        return this.isGroupMember(uid, r.id);
      default:
        return this.isGroupMember(uid, String(r.group_id));
    }
  }

  isGroupMember(uid: string, groupId: string): boolean {
    const g = this.rows.group.get(groupId);
    if (g?.owner_uid === uid) return true;
    for (const m of this.rows.member.values()) {
      if (m.group_id === groupId && m.uid === uid && !m.deleted_at) return true;
    }
    return false;
  }

  private apply(uid: string, op: PushOp): PushResult {
    const table = this.rows[op.entity];
    const existing = table.get(op.id);
    const fail = (code: string, error: string): PushResult => ({ entity: op.entity, id: op.id, status: 'error', code, error });
    if (op.entity === 'expense') {
      const total = Number(op.row.amount_minor);
      const sum = (xs: unknown, k: string) => ((xs as Record<string, number>[]) ?? []).reduce((a, x) => a + Number(x[k]), 0);
      if (sum(op.row.payers, 'amount_minor') !== total) return fail('23514', 'FS_PAYERS_SUM: payers must add up');
      if (sum(op.row.splits, 'share_minor') !== total) return fail('23514', 'FS_SPLITS_SUM: shares must add up');
    }
    if (existing) {
      if (!this.canSee(uid, op.entity, existing)) return fail('42501', 'FS_FORBIDDEN: not allowed');
      if (!lwwAccept(existing, op.base, op.row)) {
        return { entity: op.entity, id: op.id, status: 'rejected', row: existing };
      }
      // Server-owned columns survive client writes.
      const keep: Record<string, unknown> = {};
      for (const k of ['owner_uid', 'member_a_uid', 'member_b_uid', 'status', 'a_name', 'b_name', 'author_uid', 'uid', 'role', 'group_id', 'pair_id']) {
        if (k in existing) keep[k] = existing[k];
      }
      const next = { ...existing, ...op.row, ...keep, server_updated_at: this.stamp() } as WireRow;
      table.set(op.id, next);
      return { entity: op.entity, id: op.id, status: 'applied', row: next };
    }
    const row: WireRow = { ...op.row, server_updated_at: this.stamp() };
    if (op.entity === 'private_friend') row.owner_uid = uid;
    if (op.entity === 'pair') Object.assign(row, { member_a_uid: uid, member_b_uid: null, b_name: '', status: 'pending' });
    if (op.entity === 'group') row.owner_uid = uid;
    if (op.entity === 'comment') row.author_uid = uid;
    if (op.entity === 'member' && row.uid && row.uid !== uid) return fail('42501', 'new row violates row-level security policy');
    if (op.entity === 'private_txn' && this.rows.private_friend.get(String(row.friend_id))?.owner_uid !== uid) {
      return fail('42501', 'FS_FORBIDDEN: not your friend');
    }
    if (op.entity !== 'group' && op.entity !== 'pair' && op.entity !== 'private_friend' && !this.canSee(uid, op.entity, row)) {
      return fail('42501', 'new row violates row-level security policy');
    }
    table.set(op.id, row);
    return { entity: op.entity, id: op.id, status: 'applied', row };
  }

  pull(uid: string, since: string | null): PullResult {
    const out: PullResult = {
      cursor: new Date(this.clock).toISOString(),
      uid,
      more: false,
      memberships: {
        pairs: [...this.rows.pair.values()]
          .filter((p) => this.canSee(uid, 'pair', p) && p.status !== 'unlinked' && !p.deleted_at)
          .map((p) => p.id),
        groups: [...this.rows.group.values()].filter((g) => this.canSee(uid, 'group', g) && !g.deleted_at).map((g) => g.id),
      },
    };
    let cursor = this.clock;
    for (const e of ENTITY_ORDER) {
      let rows = [...this.rows[e].values()]
        .filter((r) => this.canSee(uid, e, r) && (since == null || Date.parse(String(r.server_updated_at)) > Date.parse(since)))
        .sort((a, b) => Date.parse(String(a.server_updated_at)) - Date.parse(String(b.server_updated_at)));
      if (this.pageLimit != null && rows.length >= this.pageLimit) {
        rows = rows.slice(0, this.pageLimit);
        out.more = true;
        // Same as fs_pull: step back 1 ms from the page's last row.
        cursor = Math.min(cursor, Date.parse(String(rows[rows.length - 1]!.server_updated_at)) - 1);
      }
      out[e] = rows;
    }
    out.cursor = new Date(cursor).toISOString();
    return out;
  }

  // --- what the sharing RPCs do, minus tokens ---
  redeemPair(uid: string, pairId: string, name: string): WireRow {
    const p = this.rows.pair.get(pairId)!;
    const next = { ...p, member_b_uid: uid, b_name: name, status: 'active', server_updated_at: this.stamp() } as WireRow;
    this.rows.pair.set(pairId, next);
    return next;
  }

  unlinkPair(pairId: string): void {
    const p = this.rows.pair.get(pairId)!;
    this.rows.pair.set(pairId, { ...p, status: 'unlinked', server_updated_at: this.stamp() });
  }

  claimSeat(uid: string, memberId: string): WireRow {
    const m = this.rows.member.get(memberId)!;
    const next = { ...m, uid, joined_at: new Date(this.clock).toISOString(), server_updated_at: this.stamp() } as WireRow;
    this.rows.member.set(memberId, next);
    return next;
  }
}
