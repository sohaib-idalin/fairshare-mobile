import type { SplitMethod } from './split';

/**
 * Data tier (see Documentation/SyncStrategy.md):
 *  - local:   on this device only, no account needed
 *  - private: synced to your own account, visible only to you
 *  - shared:  synced and visible to the other people in a friend pair or group
 * Children (transactions, expenses, members, comments) carry their parent's tier.
 */
export type Tier = 'local' | 'private' | 'shared';

/** Sync envelope carried by every syncable entity (see <Sync_Offline_Specification>). */
export interface Envelope {
  createdAt: string; // ISO instant
  updatedAt: number; // HLC-lite epoch ms
  serverUpdatedAt: number | null;
  deletedAt: string | null; // tombstone
  rev: number;
  lastEditedBy: { deviceId: string; displayName: string };
  tier: Tier;
  /**
   * Local only, never sent: the `updatedAt` the server last confirmed for this
   * row. A synced row with `updatedAt !== syncedUpdatedAt` has an edit waiting
   * to be pushed — this IS the outbox (see DecisionLog ADR-012).
   */
  syncedUpdatedAt?: number;
  /**
   * Local only, never sent: this row was in the cloud and has been moved back
   * to Local. Its id may still exist on the server (a tombstone, an unlinked
   * pair, a group others still use), so moving it into a cloud tier again
   * gives it fresh ids (see src/sync/rekey.ts) and server rows with the old
   * ids are ignored.
   */
  cloudRetired?: boolean;
}

export interface Friend extends Envelope {
  id: string;
  name: string;
  note?: string;
  avatarColor?: string;
  phone?: string;
  defaultCurrency?: string;
  archived: boolean;
  pinned: boolean;
  /** Shared friends only: which seat of the server-side pair is yours. */
  pairSlot?: 'a' | 'b';
  /** Shared friends only: pending until the other person joins. */
  pairStatus?: 'pending' | 'active' | 'unlinked';
  /** Shared friends only: the name the other person uses for themselves. */
  peerName?: string;
}

export type FriendTxnType = 'give' | 'receive' | 'settlement';

export interface FriendTransaction extends Envelope {
  id: string;
  friendId: string;
  type: FriendTxnType;
  /** For settlement only: who paid whom. 'friend' = friend paid you. */
  settlementPayer?: 'you' | 'friend';
  amountMinor: number;
  currency: string;
  occurredOn: string; // YYYY-MM-DD calendar date
  note?: string;
  category?: string;
}

export interface Group extends Envelope {
  id: string;
  name: string;
  emoji?: string;
  color?: string;
  currency: string; // default currency for new expenses
  note?: string;
  archived: boolean;
  pinned: boolean;
}

/**
 * Every group member is either you or one of your friends.
 *
 * A third `placeholder` kind (a bare name not in your friend list) was specified
 * and typed but never built — no code path could produce one. Adding someone to
 * a group creates a friend, deliberately, so that person has one identity
 * everywhere in the app. Removed 2026-07-26.
 */
export type MemberKind = 'you' | 'friend';

export interface GroupMember extends Envelope {
  id: string;
  groupId: string;
  displayName: string;
  /** Derived per device: 'you' is the member whose account is yours. */
  kind: MemberKind;
  /** Per-user, non-synced link to a local friend (powers the Friend↔Group view). */
  linkedFriendId?: string;
  defaultWeight: number;
  role: 'owner' | 'member';
  /** Shared groups: the account holding this seat, or null if nobody claimed it. */
  uid?: string | null;
  joinedAt?: string | null;
  /** Shared groups: set when the account holding this seat left the group. */
  leftAt?: string | null;
}

/** A comment on an expense in a shared group. */
export interface ExpenseComment extends Envelope {
  id: string;
  expenseId: string;
  groupId: string;
  authorUid: string;
  authorName: string;
  body: string;
}

export type ExpenseType = 'expense' | 'income' | 'transfer';

export interface ExpensePayer {
  memberId: string;
  amountMinor: number;
}

export interface ExpenseSplit {
  memberId: string;
  shareMinor: number;
}

/**
 * The exchange rate in force when an expense was entered in a currency other
 * than its group's (see <Money_Specification> §5). Stored as a decimal STRING so
 * no precision is lost, and captured once so a later rate change never rewrites
 * history. The original `amountMinor`/`currency` remain the source of truth —
 * this only drives the approximate group-currency view.
 */
export interface RateSnapshot {
  base: string; // the expense's currency
  quote: string; // the group's currency
  rate: string; // 1 base = <rate> quote
  source: 'snapshot' | 'manual';
  fetchedAt: string; // ISO instant
}

export interface Expense extends Envelope {
  id: string;
  groupId: string;
  type: ExpenseType;
  title?: string;
  category?: string;
  occurredOn: string; // YYYY-MM-DD
  note?: string;
  currency: string;
  amountMinor: number; // total
  splitMethod: SplitMethod;
  payers: ExpensePayer[];
  splits: ExpenseSplit[];
  /** Present only when `currency` differs from the group's currency. */
  rate?: RateSnapshot;
}

export interface AppSettings {
  defaultCurrency: string;
  theme: 'light' | 'dark' | 'system';
  displayName: string;
  onboarded: boolean;
  roundBalances: boolean;
}

/** What an attachment is pinned to. */
export type AttachmentOwner = 'friendTxn' | 'expense';

/** A locally-stored receipt/photo/PDF. Blob lives in the same row (Tier 0 = on-device only). */
export interface Attachment {
  id: string;
  ownerType: AttachmentOwner;
  ownerId: string;
  name: string;
  mime: string;
  size: number; // bytes (compressed)
  width?: number;
  height?: number;
  /**
   * Where the file is. Mobile app: a file in the app's document folder on
   * Android/iOS, a data: URL on web. (The web app keeps a Blob here instead;
   * attachments never sync, so the two never meet.)
   */
  uri: string;
  createdAt: number; // epoch ms
}

/** Attachment metadata without the file location — for lists and previews. */
export type AttachmentMeta = Omit<Attachment, 'uri'>;

/** A persisted local activity-feed entry (see <Feature_Specification> → Activity feed). */
export type ActivityKind =
  | 'friend.add'
  | 'friend.merge'
  | 'friend.delete'
  | 'txn.add'
  | 'txn.settle'
  | 'group.add'
  | 'group.delete'
  | 'expense.add'
  | 'expense.settle'
  | 'reminder.sent'
  | 'sync.conflict'
  | 'share.start'
  | 'share.join'
  | 'share.leave'
  | 'tier.change'
  | 'backup.restore';

export interface ActivityEntry {
  id: string;
  ts: number; // epoch ms (HLC-lite)
  kind: ActivityKind;
  title: string;
  subtitle?: string;
  amountMinor?: number;
  currency?: string;
  /** Deep-link target, e.g. /friends/{id} or /groups/{id}. */
  link?: string;
}

/** A user-defined expense category (beyond the ~20 built-ins). */
export interface CustomCategory {
  key: string; // uuid
  label: string;
  createdAt: number;
}

/** A saved expense shape that can be re-added in one tap (per group). */
export interface ExpenseTemplate {
  id: string;
  groupId: string;
  name: string;
  title?: string;
  category?: string;
  amountMinor?: number;
  splitMethod: SplitMethod;
  payers: ExpensePayer[];
  splits: ExpenseSplit[];
  createdAt: number;
}

/** A single field change recorded for the last-N edit history. */
export interface EditChange {
  field: string;
  from: string;
  to: string;
}
export interface EditHistoryEntry {
  id: string;
  entityType: AttachmentOwner; // 'friendTxn' | 'expense'
  entityId: string;
  ts: number;
  by: string;
  changes: EditChange[];
}
