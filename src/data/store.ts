import { and, desc, eq, getTableColumns, gt, inArray, sql, type SQL } from 'drizzle-orm';
import type { BaseSQLiteDatabase, SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';
import * as schema from './schema';
import { MIGRATIONS } from './migrations';
import { notify, type TableName } from './changes';
import type { OutboxEntry, SafetyExport } from '@/sync/types';
import type {
  ActivityEntry,
  Attachment,
  CustomCategory,
  EditHistoryEntry,
  Expense,
  ExpenseComment,
  ExpenseTemplate,
  Friend,
  FriendTransaction,
  Group,
  GroupMember,
} from '@/domain/types';

/**
 * The repositories' view of the database: one typed handle per table with the
 * few operations they use (get, put, list, list by an indexed column, delete),
 * on real SQLite tables. Rows come back as the domain objects the web app
 * uses: SQL NULL becomes a missing field, so `note?: string` stays true.
 *
 * Every write tells `changes` which table moved, so screens reading through
 * `useAppData` redraw.
 */
export type SqliteDb = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

type AnyTable = SQLiteTable & { id?: SQLiteColumn; key?: SQLiteColumn };

function stripNulls<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) if (v !== null && v !== undefined) out[k] = v;
  return out as T;
}

/** Fill every column the object leaves out with NULL, so a put replaces the whole row. */
function fullRow(table: AnyTable, obj: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(getTableColumns(table))) out[k] = (obj as Record<string, unknown>)[k] ?? null;
  return out;
}

function sortRows<T>(rows: T[], field: string): T[] {
  const key = (r: T) => (r as Record<string, unknown>)[field] as string | number;
  return [...rows].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

export class Table<T extends object> {
  constructor(
    private readonly db: SqliteDb,
    private readonly table: AnyTable,
    private readonly name: TableName,
    private readonly pk: SQLiteColumn,
  ) {}

  async get(id: string): Promise<T | undefined> {
    return this.getSync(id);
  }
  getSync(id: string): T | undefined {
    const row = this.db.select().from(this.table).where(eq(this.pk, id)).get() as Record<string, unknown> | undefined;
    return row ? stripNulls<T>(row) : undefined;
  }
  async toArray(): Promise<T[]> {
    return this.allSync();
  }
  allSync(where?: SQL): T[] {
    const q = this.db.select().from(this.table);
    const rows = (where ? q.where(where) : q).all() as Record<string, unknown>[];
    return rows.map((r) => stripNulls<T>(r));
  }
  /** How many rows there are, counted by SQLite without reading them. */
  countSync(where?: SQL): number {
    const q = this.db.select({ n: sql<number>`count(*)` }).from(this.table);
    const row = (where ? q.where(where) : q).get() as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }
  /** How many rows have a number column above `value` (the column should be indexed). */
  countAboveSync(field: keyof T & string, value: number): number {
    return this.countSync(gt(this.column(field), value));
  }
  /** The `n` rows with the highest value in a column, highest first, read by SQLite. */
  latestSync(field: keyof T & string, n: number): T[] {
    const rows = this.db.select().from(this.table).orderBy(desc(this.column(field))).limit(n).all() as Record<string, unknown>[];
    return rows.map((r) => stripNulls<T>(r));
  }
  private column(field: string): SQLiteColumn {
    const col = (this.table as unknown as Record<string, SQLiteColumn>)[field];
    if (!col) throw new Error(`No column ${field} on ${this.name}`);
    return col;
  }
  /** Rows whose column `field` equals `value` (the column should be indexed). */
  where(field: keyof T & string) {
    const col = (this.table as unknown as Record<string, SQLiteColumn>)[field];
    if (!col) throw new Error(`No column ${field} on ${this.name}`);
    return {
      equals: (value: string) => this.collection(eq(col, value)),
      /** Rows whose column is any of `values` (none for an empty list). */
      anyOf: (values: string[]) => this.collection(values.length ? inArray(col, values) : sql`0`),
    };
  }
  /** Reads and writes over the rows matching `cond`. */
  private collection(cond: SQL) {
    return {
      toArray: async () => this.allSync(cond),
      allSync: () => this.allSync(cond),
      /** One column of the matching rows, without reading the rest of each row. */
      pluckSync: (field: keyof T & string): unknown[] =>
        (this.db.selectDistinct({ v: this.column(field) }).from(this.table).where(cond).all() as { v: unknown }[]).map((r) => r.v),
      count: async () => this.allSync(cond).length,
      primaryKeys: async () => this.allSync(cond).map((r) => this.keyOf(r)),
      delete: async () => {
        this.db.delete(this.table).where(cond).run();
        notify(this.name);
      },
      modify: async (change: Partial<T> | ((row: T) => void)) => this.modifyRows(this.allSync(cond), change),
    };
  }
  /** Changes each row, by a patch or by a function that edits the row in place. */
  private async modifyRows(rows: T[], change: Partial<T> | ((row: T) => void)): Promise<void> {
    for (const r of rows) {
      const next = { ...r };
      if (typeof change === 'function') change(next);
      else Object.assign(next, change);
      this.putSync(next);
    }
  }
  /** Rows with `a` and `b` equal to the pair: `where('[a+b]').equals([x, y])`. */
  whereCompound(a: keyof T & string, b: keyof T & string) {
    const cols = this.table as unknown as Record<string, SQLiteColumn>;
    const ca = cols[a];
    const cb = cols[b];
    if (!ca || !cb) throw new Error(`No columns ${a}, ${b} on ${this.name}`);
    return {
      equals: ([x, y]: [string, string]) => {
        const cond = and(eq(ca, x), eq(cb, y));
        return {
          toArray: async () => this.allSync(cond),
          allSync: () => this.allSync(cond),
          sortBy: async (field: keyof T & string) => sortRows(this.allSync(cond), field),
          delete: async () => {
            this.db.delete(this.table).where(cond).run();
            notify(this.name);
          },
        };
      },
    };
  }
  /** Rows sorted by `field`, oldest first, with an optional limit. */
  orderBy(field: keyof T & string) {
    let lim: number | undefined;
    const rows = () => {
      const sorted = sortRows(this.allSync(), field);
      return lim === undefined ? sorted : sorted.slice(0, lim);
    };
    const api = {
      limit: (n: number) => {
        lim = n;
        return api;
      },
      toArray: async () => rows(),
      primaryKeys: async () => rows().map((r) => this.keyOf(r)),
    };
    return api;
  }
  /** Rows matching a JavaScript test (a full scan; fine at this app's sizes). */
  filter(fn: (row: T) => boolean) {
    const rows = () => this.allSync().filter(fn);
    return {
      toArray: async () => rows(),
      first: async () => rows()[0],
      count: async () => rows().length,
      primaryKeys: async () => rows().map((r) => this.keyOf(r)),
      delete: async () => this.bulkDelete(rows().map((r) => this.keyOf(r))),
      modify: async (change: Partial<T> | ((row: T) => void)) => this.modifyRows(rows(), change),
    };
  }
  toCollection() {
    return { primaryKeys: async () => this.allSync().map((r) => this.keyOf(r)) };
  }
  async bulkDelete(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    for (let i = 0; i < ids.length; i += 500) {
      this.db.delete(this.table).where(inArray(this.pk, ids.slice(i, i + 500))).run();
    }
    notify(this.name);
  }
  async put(obj: T): Promise<void> {
    this.putSync(obj);
  }
  putSync(obj: T): void {
    const row = fullRow(this.table, obj);
    this.db
      .insert(this.table)
      .values(row as never)
      .onConflictDoUpdate({ target: this.pk, set: row as never })
      .run();
    notify(this.name);
  }
  async add(obj: T): Promise<void> {
    this.db.insert(this.table).values(fullRow(this.table, obj) as never).run();
    notify(this.name);
  }
  async bulkAdd(objs: T[]): Promise<void> {
    if (objs.length === 0) return;
    this.db.insert(this.table).values(objs.map((o) => fullRow(this.table, o)) as never).run();
    notify(this.name);
  }
  async bulkPut(objs: T[]): Promise<void> {
    for (const o of objs) this.putSync(o);
  }
  async delete(id: string): Promise<void> {
    this.db.delete(this.table).where(eq(this.pk, id)).run();
    notify(this.name);
  }
  async clear(): Promise<void> {
    this.db.delete(this.table).run();
    notify(this.name);
  }
  async count(): Promise<number> {
    const r = this.db.select({ n: sql<number>`count(*)` }).from(this.table).get() as { n: number } | undefined;
    return r?.n ?? 0;
  }
  private keyOf(row: T): string {
    const k = this.name === 'customCategories' || this.name === 'meta' || this.name === 'outbox' ? 'key' : 'id';
    return (row as Record<string, unknown>)[k] as string;
  }
}


const ALL_TABLES: TableName[] = [
  'friends', 'friendTransactions', 'groups', 'groupMembers', 'expenses', 'comments',
  'attachments', 'activity', 'customCategories', 'expenseTemplates', 'editHistory', 'meta',
  'outbox', 'safetyExports',
];

export class Store {
  readonly friends: Table<Friend>;
  readonly friendTransactions: Table<FriendTransaction>;
  readonly groups: Table<Group>;
  readonly groupMembers: Table<GroupMember>;
  readonly expenses: Table<Expense>;
  readonly comments: Table<ExpenseComment>;
  readonly attachments: Table<Attachment>;
  readonly activity: Table<ActivityEntry>;
  readonly customCategories: Table<CustomCategory>;
  readonly expenseTemplates: Table<ExpenseTemplate>;
  readonly editHistory: Table<EditHistoryEntry>;
  readonly meta: Table<{ key: string; value: unknown }>;
  readonly outbox: Table<OutboxEntry>;
  readonly safetyExports: Table<SafetyExport>;
  private txQueue: Promise<unknown> = Promise.resolve();

  constructor(readonly db: SqliteDb) {
    const s = schema;
    this.friends = new Table(db, s.friends, 'friends', s.friends.id);
    this.friendTransactions = new Table(db, s.friendTransactions, 'friendTransactions', s.friendTransactions.id);
    this.groups = new Table(db, s.groups, 'groups', s.groups.id);
    this.groupMembers = new Table(db, s.groupMembers, 'groupMembers', s.groupMembers.id);
    this.expenses = new Table(db, s.expenses, 'expenses', s.expenses.id);
    this.comments = new Table(db, s.comments, 'comments', s.comments.id);
    this.attachments = new Table(db, s.attachments, 'attachments', s.attachments.id);
    this.activity = new Table(db, s.activity, 'activity', s.activity.id);
    this.customCategories = new Table(db, s.customCategories, 'customCategories', s.customCategories.key);
    this.expenseTemplates = new Table(db, s.expenseTemplates, 'expenseTemplates', s.expenseTemplates.id);
    this.editHistory = new Table(db, s.editHistory, 'editHistory', s.editHistory.id);
    this.meta = new Table(db, s.meta, 'meta', s.meta.key);
    this.outbox = new Table(db, s.outbox, 'outbox', s.outbox.key);
    this.safetyExports = new Table(db, s.safetyExports, 'safetyExports', s.safetyExports.id);
  }

  /** A table by name, as the web app's `db.table(name)`. */
  table(name: 'friends' | 'friendTransactions' | 'groups' | 'groupMembers' | 'expenses' | 'comments'): Table<object> {
    return this[name] as unknown as Table<object>;
  }

  /**
   * Runs `fn` inside one SQLite transaction: all of it lands, or none of it.
   * Transactions queue behind each other, so two never interleave.
   */
  transaction<R>(...args: [...unknown[], () => Promise<R>]): Promise<R> {
    // Accepts the web app's (mode, ...tables, fn) form too; only fn matters here.
    const fn = args[args.length - 1] as () => Promise<R>;
    const run = async () => {
      this.db.run(sql`BEGIN`);
      try {
        const r = await fn();
        this.db.run(sql`COMMIT`);
        return r;
      } catch (e) {
        this.db.run(sql`ROLLBACK`);
        // Screens may have redrawn from the rolled-back writes; redraw them again.
        for (const t of ALL_TABLES) notify(t);
        throw e;
      }
    };
    const next = this.txQueue.then(run, run);
    this.txQueue = next.catch(() => {});
    return next;
  }
}

/** Brings the database up to the newest schema. Safe to run on every start. */
export function migrate(db: SqliteDb): number {
  const row = db.get<{ user_version: number }>(sql`PRAGMA user_version`);
  let version = row?.user_version ?? 0;
  for (; version < MIGRATIONS.length; version++) {
    db.run(sql`BEGIN`);
    try {
      for (const stmt of MIGRATIONS[version]!) db.run(sql.raw(stmt));
      db.run(sql.raw(`PRAGMA user_version = ${version + 1}`));
      db.run(sql`COMMIT`);
    } catch (e) {
      db.run(sql`ROLLBACK`);
      throw e;
    }
  }
  return version;
}

let current: Store | null = null;

/** Set the database the repositories use (the phone's file, or a test database). */
export function openStore(db: SqliteDb): Store {
  migrate(db);
  current = new Store(db);
  return current;
}

export function store(): Store {
  if (!current) throw new Error('Database not opened yet');
  return current;
}
