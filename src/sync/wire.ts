import type {
  Envelope,
  Expense,
  ExpenseComment,
  Friend,
  FriendTransaction,
  Group,
  GroupMember,
  Tier,
} from '@/domain/types';
import type { Entity, WireRow } from './types';

/**
 * Pure mapping between local rows (camelCase, per-device meaning) and server
 * rows (snake_case, shared meaning). No I/O here, so every rule is unit-tested.
 *
 * Two mappings carry meaning rather than just renaming:
 *  - A friend pair is orientation-free on the server: seat a (who shared) and
 *    seat b (who joined). "You gave" on one phone is "they gave" on the other,
 *    so pair payments store WHO PAID (payer_slot) and each device turns that
 *    into give/receive from its own seat.
 *  - A group member's kind ('you' | 'friend') is derived on each device from
 *    the account holding the seat; linkedFriendId never leaves the device.
 */

export interface WireContext {
  /** The signed-in account. */
  uid: string;
  deviceId: string;
  displayName: string;
}

// ------------------------------------------------------------ helpers
type Opt<K extends string, V> = { [P in K]?: V };
function opt<K extends string, V>(key: K, v: V | null | undefined): Opt<K, V> {
  return (v === null || v === undefined || v === '' ? {} : { [key]: v }) as Opt<K, V>;
}
/** A text column, or '' when missing. */
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const iso = (v: unknown): string | null => (typeof v === 'string' && v ? new Date(v).toISOString() : null);

export function msToIso(ms: number | null | undefined): string | null {
  return ms == null ? null : new Date(ms).toISOString();
}

function envelopeOut(e: Envelope): Pick<WireRow, 'updated_at' | 'rev' | 'deleted_at'> & Record<string, unknown> {
  return {
    created_at: e.createdAt,
    updated_at: e.updatedAt,
    rev: e.rev,
    deleted_at: e.deletedAt,
    last_edited_by: { device_id: e.lastEditedBy.deviceId, display_name: e.lastEditedBy.displayName },
  };
}

export function envelopeIn(w: WireRow, tier: Tier): Envelope {
  const leb = (w.last_edited_by ?? {}) as { device_id?: string; display_name?: string };
  const sua = typeof w.server_updated_at === 'string' ? Date.parse(w.server_updated_at) : null;
  return {
    createdAt: iso(w.created_at) ?? new Date().toISOString(),
    updatedAt: Number(w.updated_at),
    serverUpdatedAt: sua,
    deletedAt: iso(w.deleted_at),
    rev: Number(w.rev) || 1,
    lastEditedBy: { deviceId: leb.device_id ?? 'server', displayName: leb.display_name ?? '' },
    tier,
    syncedUpdatedAt: Number(w.updated_at),
  };
}

// ------------------------------------------------------------ friends (private)
export function privateFriendOut(f: Friend): WireRow {
  return {
    id: f.id,
    ...envelopeOut(f),
    name: f.name,
    note: f.note ?? null,
    avatar_color: f.avatarColor ?? null,
    phone: f.phone ?? null,
    default_currency: f.defaultCurrency ?? null,
    archived: f.archived,
    pinned: f.pinned,
  };
}

export function privateFriendIn(w: WireRow): Friend {
  return {
    id: w.id,
    name: text(w.name),
    archived: Boolean(w.archived),
    pinned: Boolean(w.pinned),
    ...opt('note', str(w.note)),
    ...opt('avatarColor', str(w.avatar_color)),
    ...opt('phone', str(w.phone)),
    ...opt('defaultCurrency', str(w.default_currency)),
    ...envelopeIn(w, 'private'),
  };
}

export function privateTxnOut(t: FriendTransaction): WireRow {
  return {
    id: t.id,
    ...envelopeOut(t),
    friend_id: t.friendId,
    type: t.type,
    settlement_payer: t.type === 'settlement' ? (t.settlementPayer ?? 'you') : null,
    amount_minor: t.amountMinor,
    currency: t.currency,
    occurred_on: t.occurredOn,
    note: t.note ?? null,
    category: t.category ?? null,
  };
}

export function privateTxnIn(w: WireRow): FriendTransaction {
  const type = w.type as FriendTransaction['type'];
  return {
    id: w.id,
    friendId: String(w.friend_id),
    type,
    ...(type === 'settlement' ? { settlementPayer: (w.settlement_payer as 'you' | 'friend') ?? 'you' } : {}),
    amountMinor: Number(w.amount_minor),
    currency: String(w.currency),
    occurredOn: String(w.occurred_on).slice(0, 10),
    ...opt('note', str(w.note)),
    ...opt('category', str(w.category)),
    ...envelopeIn(w, 'private'),
  };
}

// ------------------------------------------------------------ friend pairs (shared)
export type Slot = 'a' | 'b';
export const otherSlot = (s: Slot): Slot => (s === 'a' ? 'b' : 'a');

/** The pair row the sharer creates. Only ever pushed once (see engine). */
export function pairOut(f: Friend, ctx: WireContext): WireRow {
  return {
    id: f.id,
    ...envelopeOut(f),
    a_name: ctx.displayName.slice(0, 60),
    migration_state: 'complete',
  };
}

/** Server-owned facts about a pair, to merge into the local friend. */
export function pairFacts(w: WireRow, uid: string): Required<Pick<Friend, 'pairSlot' | 'pairStatus' | 'peerName'>> {
  const slot: Slot = w.member_a_uid === uid ? 'a' : 'b';
  const peer = text(slot === 'a' ? w.b_name : w.a_name);
  return {
    pairSlot: slot,
    pairStatus: (w.status as Friend['pairStatus']) ?? 'pending',
    peerName: peer,
  };
}

export function pairTxnOut(t: FriendTransaction, mySlot: Slot): WireRow {
  const peer = otherSlot(mySlot);
  let kind: 'payment' | 'settlement' = 'payment';
  let payer: Slot;
  switch (t.type) {
    case 'give':
      payer = mySlot;
      break;
    case 'receive':
      payer = peer;
      break;
    default:
      kind = 'settlement';
      payer = t.settlementPayer === 'friend' ? peer : mySlot;
  }
  return {
    id: t.id,
    ...envelopeOut(t),
    pair_id: t.friendId,
    kind,
    payer_slot: payer,
    amount_minor: t.amountMinor,
    currency: t.currency,
    occurred_on: t.occurredOn,
    note: t.note ?? null,
    category: t.category ?? null,
  };
}

export function pairTxnIn(w: WireRow, mySlot: Slot): FriendTransaction {
  const mine = w.payer_slot === mySlot;
  const base = {
    id: w.id,
    friendId: String(w.pair_id),
    amountMinor: Number(w.amount_minor),
    currency: String(w.currency),
    occurredOn: String(w.occurred_on).slice(0, 10),
    ...opt('note', str(w.note)),
    ...opt('category', str(w.category)),
    ...envelopeIn(w, 'shared'),
  };
  if (w.kind === 'settlement') {
    return { ...base, type: 'settlement', settlementPayer: mine ? 'you' : 'friend' };
  }
  return { ...base, type: mine ? 'give' : 'receive' };
}

// ------------------------------------------------------------ groups
export function groupOut(g: Group): WireRow {
  return {
    id: g.id,
    ...envelopeOut(g),
    name: g.name,
    emoji: g.emoji ?? null,
    color: g.color ?? null,
    currency: g.currency,
    note: g.note ?? null,
    archived: g.archived,
    migration_state: 'complete',
  };
}

/** `local` keeps what never syncs (pinned). */
export function groupIn(w: WireRow, local?: Group): Group {
  return {
    id: w.id,
    name: text(w.name),
    currency: String(w.currency),
    archived: Boolean(w.archived),
    pinned: local?.pinned ?? false,
    ...opt('emoji', str(w.emoji)),
    ...opt('color', str(w.color)),
    ...opt('note', str(w.note)),
    ...envelopeIn(w, 'shared'),
  };
}

export function memberOut(m: GroupMember): WireRow {
  return {
    id: m.id,
    ...envelopeOut(m),
    group_id: m.groupId,
    display_name: m.displayName,
    default_weight: m.defaultWeight,
    role: m.role,
    uid: m.uid ?? null,
    joined_at: m.joinedAt ?? null,
  };
}

/** `local` keeps the device-only link to a friend. */
export function memberIn(w: WireRow, uid: string, local?: GroupMember): GroupMember {
  const memberUid = str(w.uid) ?? null;
  return {
    id: w.id,
    groupId: String(w.group_id),
    displayName: text(w.display_name),
    kind: memberUid !== null && memberUid === uid ? 'you' : 'friend',
    defaultWeight: Number(w.default_weight ?? 1),
    role: w.role === 'owner' ? 'owner' : 'member',
    uid: memberUid,
    joinedAt: iso(w.joined_at),
    leftAt: iso(w.left_at),
    ...(local?.linkedFriendId && !(memberUid !== null && memberUid === uid)
      ? { linkedFriendId: local.linkedFriendId }
      : {}),
    ...envelopeIn(w, 'shared'),
  };
}

export function expenseOut(e: Expense): WireRow {
  return {
    id: e.id,
    ...envelopeOut(e),
    group_id: e.groupId,
    type: e.type,
    title: e.title ?? null,
    category: e.category ?? null,
    occurred_on: e.occurredOn,
    note: e.note ?? null,
    currency: e.currency,
    amount_minor: e.amountMinor,
    split_method: e.splitMethod,
    rate: e.rate ?? null,
    payers: e.payers.map((p) => ({ member_id: p.memberId, amount_minor: p.amountMinor })),
    splits: e.splits.map((s) => ({ member_id: s.memberId, share_minor: s.shareMinor })),
  };
}

export function expenseIn(w: WireRow): Expense {
  const payers = (w.payers as { member_id: string; amount_minor: number }[] | undefined) ?? [];
  const splits = (w.splits as { member_id: string; share_minor: number }[] | undefined) ?? [];
  return {
    id: w.id,
    groupId: String(w.group_id),
    type: w.type as Expense['type'],
    occurredOn: String(w.occurred_on).slice(0, 10),
    currency: String(w.currency),
    amountMinor: Number(w.amount_minor),
    splitMethod: w.split_method as Expense['splitMethod'],
    payers: payers.map((p) => ({ memberId: p.member_id, amountMinor: Number(p.amount_minor) })),
    splits: splits.map((s) => ({ memberId: s.member_id, shareMinor: Number(s.share_minor) })),
    ...opt('title', str(w.title)),
    ...opt('category', str(w.category)),
    ...opt('note', str(w.note)),
    ...(w.rate && typeof w.rate === 'object' ? { rate: w.rate as NonNullable<Expense['rate']> } : {}),
    ...envelopeIn(w, 'shared'),
  };
}

export function commentOut(c: ExpenseComment): WireRow {
  return {
    id: c.id,
    ...envelopeOut(c),
    expense_id: c.expenseId,
    group_id: c.groupId,
    author_name: c.authorName,
    body: c.body,
  };
}

export function commentIn(w: WireRow): ExpenseComment {
  return {
    id: w.id,
    expenseId: String(w.expense_id),
    groupId: String(w.group_id),
    authorUid: text(w.author_uid),
    authorName: text(w.author_name),
    body: text(w.body),
    ...envelopeIn(w, 'shared'),
  };
}

export const ENTITY_LABEL: Record<Entity, string> = {
  private_friend: 'friend',
  private_txn: 'transaction',
  pair: 'shared friend',
  pair_txn: 'transaction',
  group: 'group',
  member: 'group member',
  expense: 'expense',
  comment: 'comment',
};
