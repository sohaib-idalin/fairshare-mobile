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
const versions = new Map<TableName, number>();

/**
 * How many batches of changes have touched any of `tables` so far, so a
 * reader can tell whether it missed one.
 */
export function changeVersion(tables: TableName[]): number {
  let n = 0;
  for (const t of tables) n += versions.get(t) ?? 0;
  return n;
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
    for (const t of tables) versions.set(t, (versions.get(t) ?? 0) + 1);
    for (const l of listeners) l(tables);
  });
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
