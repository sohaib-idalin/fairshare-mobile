import { db } from './db';
import { removeAllAttachmentFiles } from './attachments';
import type { Store } from './store';

/**
 * Factory reset: back to a fresh install.
 *
 * The web app learned that clearing a hand-written list of tables misses the
 * one added later (the meta table was missed there). Here every table the
 * store knows is emptied, meta included, and the attachment files go too.
 * Settings live in the meta table, so they reset with it. The caller then
 * sends the user back to the first-start screen.
 */
const TABLES: (keyof Store)[] = [
  'friends',
  'friendTransactions',
  'groups',
  'groupMembers',
  'expenses',
  'comments',
  'attachments',
  'activity',
  'customCategories',
  'expenseTemplates',
  'editHistory',
  'meta',
];

export async function resetApp(): Promise<void> {
  await removeAllAttachmentFiles().catch(() => {});
  await db.transaction(async () => {
    for (const t of TABLES) await (db[t] as { clear: () => Promise<void> }).clear();
  });
}

export const RESET_TABLES = TABLES;
