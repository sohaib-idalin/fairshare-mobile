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
  friends: Table<Friend> = this.define('friends');
  friendTransactions: Table<FriendTransaction> = this.define('friendTransactions');
  groups: Table<Group> = this.define('groups');
  groupMembers: Table<GroupMember> = this.define('groupMembers');
  expenses: Table<Expense> = this.define('expenses');
  attachments: Table<Attachment> = this.define('attachments');
  activity: Table<ActivityEntry> = this.define('activity');
  customCategories: Table<CustomCategory> = this.define('customCategories', 'key');
  expenseTemplates: Table<ExpenseTemplate> = this.define('expenseTemplates');
  editHistory: Table<EditHistoryEntry> = this.define('editHistory');
  meta: Table<{ key: string; value: unknown }> = this.define('meta', 'key');
  comments: Table<ExpenseComment> = this.define('comments');
  /** Sync problems per row (the pending queue itself is the rows' envelopes). */
  outbox: Table<OutboxEntry> = this.define('outbox', 'key');
  /** Automatic JSON exports taken before a tier change or a restore. */
  safetyExports: Table<SafetyExport> = this.define('safetyExports');

  constructor(name = 'fairshare') {
    super(name);
  }
}

export const db = new FairShareDB();
