import { Minidex, type Table } from './minidex';
import type {
  Friend,
  FriendTransaction,
  Group,
  GroupMember,
  Expense,
  Attachment,
  ActivityEntry,
  CustomCategory,
  ExpenseTemplate,
  EditHistoryEntry,
  ExpenseComment,
} from '@/domain/types';
import type { OutboxEntry, SafetyExport } from '@/sync/types';

/**
 * The single local store, with the same tables as the web app's Dexie
 * database, so repositories, selectors, import/export and sync behave the same
 * way. See minidex.ts for how it is kept in memory and saved to SQLite.
 */
export class FairShareDB extends Minidex {
  friends: Table<Friend> = this.table('friends');
  friendTransactions: Table<FriendTransaction> = this.table('friendTransactions');
  groups: Table<Group> = this.table('groups');
  groupMembers: Table<GroupMember> = this.table('groupMembers');
  expenses: Table<Expense> = this.table('expenses');
  attachments: Table<Attachment> = this.table('attachments');
  activity: Table<ActivityEntry> = this.table('activity');
  customCategories: Table<CustomCategory> = this.table('customCategories', 'key');
  expenseTemplates: Table<ExpenseTemplate> = this.table('expenseTemplates');
  editHistory: Table<EditHistoryEntry> = this.table('editHistory');
  meta: Table<{ key: string; value: unknown }> = this.table('meta', 'key');
  comments: Table<ExpenseComment> = this.table('comments');
  /** Sync problems per row (the pending queue itself is the rows' envelopes). */
  outbox: Table<OutboxEntry> = this.table('outbox', 'key');
  /** Automatic JSON exports taken before a tier change or a restore. */
  safetyExports: Table<SafetyExport> = this.table('safetyExports');

  constructor(name = 'fairshare') {
    super(name);
  }
}

export const db = new FairShareDB();
