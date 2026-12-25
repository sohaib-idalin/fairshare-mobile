/**
 * A tiny change bus. Every write names the table it changed; screens that
 * read through useAppData listen and re-read. Writes from sync go through the
 * same tables, so they redraw screens too.
 */
export type TableName =
  | 'friends'
  | 'friendTransactions'
  | 'groups'
  | 'groupMembers'
  | 'expenses'
  | 'comments'
  | 'attachments'
  | 'activity'
  | 'customCategories'
  | 'expenseTemplates'
  | 'editHistory'
  | 'meta'
  | 'outbox'
  | 'safetyExports';

type Listener = (tables: Set<TableName>) => void;
const listeners = new Set<Listener>();
let pending = new Set<TableName>();
let scheduled = false;
let version = 0;

/** Goes up by one with every batch of changes, so a reader can tell whether it missed one. */
export function changeVersion(): number {
  return version;
}

export function notify(table: TableName): void {
  pending.add(table);
  if (scheduled) return;
  scheduled = true;
  // Batch every write in this tick into one redraw.
  queueMicrotask(() => {
    const tables = pending;
    pending = new Set();
    scheduled = false;
    version++;
    for (const l of listeners) l(tables);
  });
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
