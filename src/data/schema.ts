import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { ExpensePayer, ExpenseSplit, RateSnapshot, EditChange, Tier } from '@/domain/types';
import type { SplitMethod } from '@/domain/split';
import type { Entity } from '@/sync/types';

/**
 * The phone's database. One real table per kind of thing, with the same
 * fields as the web app's records so export files and sync carry over as they
 * are. Column keys match the domain types; column names are snake_case.
 *
 * Every table that syncs carries the envelope: when it was made and changed,
 * its server version, tombstone, revision, who edited it last and its tier.
 */
const envelope = () => ({
  createdAt: text('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  serverUpdatedAt: integer('server_updated_at'),
  deletedAt: text('deleted_at'),
  rev: integer('rev').notNull().default(1),
  lastEditedBy: text('last_edited_by', { mode: 'json' }).$type<{ deviceId: string; displayName: string }>().notNull(),
  tier: text('tier').$type<Tier>().notNull().default('local'),
  syncedUpdatedAt: integer('synced_updated_at'),
  cloudRetired: integer('cloud_retired', { mode: 'boolean' }),
});

export const friends = sqliteTable(
  'friends',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    note: text('note'),
    avatarColor: text('avatar_color'),
    phone: text('phone'),
    defaultCurrency: text('default_currency'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
    pairSlot: text('pair_slot').$type<'a' | 'b'>(),
    pairStatus: text('pair_status').$type<'pending' | 'active' | 'unlinked'>(),
    peerName: text('peer_name'),
    ...envelope(),
  },
  (t) => [index('friends_name').on(t.name)],
);

export const friendTransactions = sqliteTable(
  'friend_transactions',
  {
    id: text('id').primaryKey(),
    friendId: text('friend_id').notNull(),
    type: text('type').$type<'give' | 'receive' | 'settlement'>().notNull(),
    settlementPayer: text('settlement_payer').$type<'you' | 'friend'>(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull(),
    occurredOn: text('occurred_on').notNull(),
    note: text('note'),
    category: text('category'),
    ...envelope(),
  },
  (t) => [index('ftx_friend').on(t.friendId), index('ftx_date').on(t.occurredOn)],
);

export const groups = sqliteTable('groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  emoji: text('emoji'),
  color: text('color'),
  currency: text('currency').notNull(),
  note: text('note'),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
  ...envelope(),
});

export const groupMembers = sqliteTable(
  'group_members',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id').notNull(),
    displayName: text('display_name').notNull(),
    kind: text('kind').$type<'you' | 'friend'>().notNull(),
    linkedFriendId: text('linked_friend_id'),
    defaultWeight: real('default_weight').notNull().default(1),
    role: text('role').$type<'owner' | 'member'>().notNull().default('member'),
    uid: text('uid'),
    joinedAt: text('joined_at'),
    leftAt: text('left_at'),
    ...envelope(),
  },
  (t) => [index('members_group').on(t.groupId), index('members_friend').on(t.linkedFriendId)],
);

export const expenses = sqliteTable(
  'expenses',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id').notNull(),
    type: text('type').$type<'expense' | 'income' | 'transfer'>().notNull(),
    title: text('title'),
    category: text('category'),
    occurredOn: text('occurred_on').notNull(),
    note: text('note'),
    currency: text('currency').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    splitMethod: text('split_method').$type<SplitMethod>().notNull(),
    payers: text('payers', { mode: 'json' }).$type<ExpensePayer[]>().notNull(),
    splits: text('splits', { mode: 'json' }).$type<ExpenseSplit[]>().notNull(),
    rate: text('rate', { mode: 'json' }).$type<RateSnapshot>(),
    ...envelope(),
  },
  (t) => [index('expenses_group').on(t.groupId), index('expenses_date').on(t.occurredOn)],
);

export const comments = sqliteTable(
  'expense_comments',
  {
    id: text('id').primaryKey(),
    expenseId: text('expense_id').notNull(),
    groupId: text('group_id').notNull(),
    authorUid: text('author_uid').notNull(),
    authorName: text('author_name').notNull(),
    body: text('body').notNull(),
    ...envelope(),
  },
  (t) => [index('comments_expense').on(t.expenseId)],
);

/** Receipts and photos. The file itself lives in the app's document folder at `uri`. */
export const attachments = sqliteTable(
  'attachments',
  {
    id: text('id').primaryKey(),
    ownerType: text('owner_type').$type<'friendTxn' | 'expense'>().notNull(),
    ownerId: text('owner_id').notNull(),
    name: text('name').notNull(),
    mime: text('mime').notNull(),
    size: integer('size').notNull(),
    width: integer('width'),
    height: integer('height'),
    uri: text('uri').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('attachments_owner').on(t.ownerType, t.ownerId)],
);

export const activity = sqliteTable(
  'activity',
  {
    id: text('id').primaryKey(),
    ts: integer('ts').notNull(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    subtitle: text('subtitle'),
    amountMinor: integer('amount_minor'),
    currency: text('currency'),
    link: text('link'),
  },
  (t) => [index('activity_ts').on(t.ts)],
);

export const customCategories = sqliteTable('custom_categories', {
  key: text('key').primaryKey(),
  label: text('label').notNull(),
  createdAt: integer('created_at').notNull(),
});

export const expenseTemplates = sqliteTable('expense_templates', {
  id: text('id').primaryKey(),
  groupId: text('group_id').notNull(),
  name: text('name').notNull(),
  title: text('title'),
  category: text('category'),
  amountMinor: integer('amount_minor'),
  splitMethod: text('split_method').$type<SplitMethod>().notNull(),
  payers: text('payers', { mode: 'json' }).$type<ExpensePayer[]>().notNull(),
  splits: text('splits', { mode: 'json' }).$type<ExpenseSplit[]>().notNull(),
  createdAt: integer('created_at').notNull(),
});

export const editHistory = sqliteTable(
  'edit_history',
  {
    id: text('id').primaryKey(),
    entityType: text('entity_type').$type<'friendTxn' | 'expense'>().notNull(),
    entityId: text('entity_id').notNull(),
    ts: integer('ts').notNull(),
    by: text('by').notNull(),
    changes: text('changes', { mode: 'json' }).$type<EditChange[]>().notNull(),
  },
  (t) => [index('history_entity').on(t.entityType, t.entityId)],
);

/** Small values: settings, device id, sync cursors. */
export const meta = sqliteTable('meta', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).$type<unknown>(),
});

/** Rows whose last push failed (sync). The queue itself is the data; see sync/engine.ts. */
export const outbox = sqliteTable(
  'outbox',
  {
    key: text('key').primaryKey(),
    entity: text('entity').$type<Entity>().notNull(),
    id: text('id').notNull(),
    status: text('status').$type<'retrying' | 'failed'>().notNull(),
    attempts: integer('attempts').notNull(),
    code: text('code').notNull(),
    error: text('error').notNull(),
    nextAttemptAt: integer('next_attempt_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('outbox_status').on(t.status)],
);

/** Copies of the data taken before a risky sync step (moving tiers, signing out). */
export const safetyExports = sqliteTable(
  'safety_exports',
  {
    id: text('id').primaryKey(),
    createdAt: integer('created_at').notNull(),
    reason: text('reason').notNull(),
    json: text('json').notNull(),
  },
  (t) => [index('safety_created').on(t.createdAt)],
);
