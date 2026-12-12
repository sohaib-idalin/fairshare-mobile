import { db } from './db';
import type { Expense, FriendTransaction } from '@/domain/types';

/**
 * Duplicate detection for the gentle "possible duplicate — save anyway?" guard.
 * A match is same scope + same amount + same currency + same date (and same type
 * where given). Returns the matching record so the UI can describe it. The guard
 * is a non-blocking hint — saving is always still allowed.
 */
export async function findFriendTxnDuplicate(input: {
  friendId: string;
  amountMinor: number;
  currency: string;
  occurredOn: string;
  excludeId?: string;
}): Promise<FriendTransaction | undefined> {
  const rows = await db.friendTransactions.where('friendId').equals(input.friendId).toArray();
  return rows.find(
    (t) =>
      !t.deletedAt &&
      t.id !== input.excludeId &&
      t.amountMinor === input.amountMinor &&
      t.currency === input.currency &&
      t.occurredOn === input.occurredOn,
  );
}

export async function findExpenseDuplicate(input: {
  groupId: string;
  amountMinor: number;
  currency: string;
  occurredOn: string;
  type?: Expense['type'];
  excludeId?: string;
}): Promise<Expense | undefined> {
  const rows = await db.expenses.where('groupId').equals(input.groupId).toArray();
  return rows.find(
    (e) =>
      !e.deletedAt &&
      e.id !== input.excludeId &&
      e.amountMinor === input.amountMinor &&
      e.currency === input.currency &&
      e.occurredOn === input.occurredOn &&
      (input.type === undefined || e.type === input.type),
  );
}
