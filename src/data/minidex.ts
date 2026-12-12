/**
 * minidex: the small part of the Dexie API that FairShare uses, over in-memory
 * maps that are persisted by a pluggable backend (SQLite on device and web,
 * nothing in tests).
 *
 * Why: the web app's repositories, selectors, import/export and sync engine are
 * written against Dexie. Keeping the same calls means that code ports nearly
 * line for line, so both apps follow the same money and lifecycle rules.
 *
 * Model: every table lives in memory (FairShare's data is one person's ledger,
 * small enough to hold whole). Reads are plain array work. Writes change memory
 * at once, notify subscribers, and are queued for the backend. Inside
 * `db.transaction(...)` writes are journaled: if the callback throws, memory is
 * rolled back and nothing reaches the backend.
 */

export type Key = string | number | (string | number)[];

/** A persistence backend. Writes come in batches that must apply atomically. */
export interface Backend {
  load(): Promise<Record<string, unknown[]>>;
  write(batch: WriteOp[]): Promise<void>;
  clearAll(): Promise<void>;
}

export type WriteOp =
  | { type: 'put'; table: string; key: string; value: unknown }
  | { type: 'delete'; table: string; key: string }
  | { type: 'clear'; table: string };

/** A backend that keeps nothing: tests and first paint before storage opens. */
export const memoryBackend: Backend = {
  load: async () => ({}),
  write: async () => {},
  clearAll: async () => {},
};

type Row = Record<string, unknown>;

function keyString(k: unknown): string {
  return Array.isArray(k) ? JSON.stringify(k) : String(k);
}

/** Dexie-like ordering: numbers < strings < arrays; arrays compare element-wise. */
export function cmp(a: unknown, b: unknown): number {
  const rank = (v: unknown) => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : Array.isArray(v) ? 2 : 3);
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (ra === 0) return (a as number) - (b as number);
  if (ra === 1) return (a as string) < (b as string) ? -1 : (a as string) > (b as string) ? 1 : 0;
  if (ra === 2) {
    const aa = a as unknown[];
    const bb = b as unknown[];
    for (let i = 0; i < Math.min(aa.length, bb.length); i++) {
      const c = cmp(aa[i], bb[i]);
      if (c !== 0) return c;
    }
    return aa.length - bb.length;
  }
  return 0;
}

function clone<T>(v: T): T {
  // Structured clone keeps Dates/Maps if ever stored; JSON-safe data is the norm.
  return typeof structuredClone === 'function' ? structuredClone(v) : (JSON.parse(JSON.stringify(v)) as T);
}

function fieldValue(row: Row, index: string): unknown {
  if (index.startsWith('[') && index.endsWith(']')) {
    return index
      .slice(1, -1)
      .split('+')
      .map((f) => row[f]);
  }
  return row[index];
}

/** A lazily-evaluated query, like Dexie's Collection. */
export class Collection<T> {
  constructor(
    private readonly table: Table<T>,
    private readonly source: () => T[],
    private readonly filters: ((row: T) => boolean)[] = [],
    private readonly order: { index: string; reverse: boolean } | null = null,
    private readonly max: number | null = null,
  ) {}

  private with(p: Partial<{ filters: ((row: T) => boolean)[]; order: { index: string; reverse: boolean } | null; max: number | null }>): Collection<T> {
    return new Collection(this.table, this.source, p.filters ?? this.filters, p.order !== undefined ? p.order : this.order, p.max !== undefined ? p.max : this.max);
  }

  /** The live rows (not copies) after filtering, ordering and limiting. */
  private rows(): T[] {
    let rows = this.source().filter((r) => this.filters.every((f) => f(r)));
    if (this.order) {
      const { index, reverse } = this.order;
      rows = [...rows].sort((a, b) => cmp(fieldValue(a as Row, index), fieldValue(b as Row, index)));
      if (reverse) rows.reverse();
    }
    if (this.max != null) rows = rows.slice(0, this.max);
    return rows;
  }

  filter(fn: (row: T) => boolean): Collection<T> {
    return this.with({ filters: [...this.filters, fn] });
  }
  and(fn: (row: T) => boolean): Collection<T> {
    return this.filter(fn);
  }
  reverse(): Collection<T> {
    return this.with({ order: { index: this.order?.index ?? this.table.primaryKey, reverse: !(this.order?.reverse ?? false) } });
  }
  limit(n: number): Collection<T> {
    return this.with({ max: n });
  }
  async toArray(): Promise<T[]> {
    return this.rows().map(clone);
  }
  async first(): Promise<T | undefined> {
    const r = this.rows()[0];
    return r === undefined ? undefined : clone(r);
  }
  async count(): Promise<number> {
    return this.rows().length;
  }
  async primaryKeys(): Promise<string[]> {
    return this.rows().map((r) => (r as Row)[this.table.primaryKey] as string);
  }
  async keys(): Promise<unknown[]> {
    const idx = this.order?.index ?? this.table.primaryKey;
    return this.rows().map((r) => fieldValue(r as Row, idx));
  }
  async uniqueKeys(): Promise<unknown[]> {
    const seen = new Map<string, unknown>();
    for (const k of await this.keys()) seen.set(keyString(k), k);
    return [...seen.values()];
  }
  async each(fn: (row: T) => void | Promise<void>): Promise<void> {
    for (const r of this.rows()) await fn(clone(r));
  }
  async sortBy(field: string): Promise<T[]> {
    return this.rows()
      .map(clone)
      .sort((a, b) => cmp((a as Row)[field], (b as Row)[field]));
  }
  async delete(): Promise<number> {
    const keys = await this.primaryKeys();
    await this.table.bulkDelete(keys);
    return keys.length;
  }
  /** Change every matching row, with a patch object or a mutating function. */
  async modify(change: Partial<T> | ((row: T) => void)): Promise<number> {
    const rows = this.rows().map(clone);
    for (const row of rows) {
      if (typeof change === 'function') change(row);
      else Object.assign(row as object, change);
    }
    await this.table.bulkPut(rows);
    return rows.length;
  }
}

/** `table.where(index)`: the comparisons FairShare uses. */
export class WhereClause<T> {
  constructor(
    private readonly table: Table<T>,
    private readonly index: string,
  ) {}
  private col(test: (v: unknown) => boolean): Collection<T> {
    return this.table.toCollection().filter((r) => test(fieldValue(r as Row, this.index)));
  }
  equals(value: unknown): Collection<T> {
    return this.col((v) => cmp(v, value) === 0);
  }
  anyOf(values: readonly unknown[]): Collection<T> {
    const set = new Set(values.map(keyString));
    return this.col((v) => v !== undefined && set.has(keyString(v)));
  }
  above(value: unknown): Collection<T> {
    return this.col((v) => v !== undefined && v !== null && cmp(v, value) > 0);
  }
  aboveOrEqual(value: unknown): Collection<T> {
    return this.col((v) => v !== undefined && v !== null && cmp(v, value) >= 0);
  }
  below(value: unknown): Collection<T> {
    return this.col((v) => v !== undefined && v !== null && cmp(v, value) < 0);
  }
  between(lo: unknown, hi: unknown, includeLo = true, includeHi = false): Collection<T> {
    return this.col((v) => {
      if (v === undefined || v === null) return false;
      const a = cmp(v, lo);
      const b = cmp(v, hi);
      return (includeLo ? a >= 0 : a > 0) && (includeHi ? b <= 0 : b < 0);
    });
  }
}

// The second parameter mirrors Dexie's Table<T, Key>; keys here are always strings.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept so Dexie-style Table<T, Key> types still fit
export class Table<T, _Key = string> {
  /** Rows by primary key string. */
  readonly rows = new Map<string, T>();


  constructor(
    readonly db: Minidex,
    readonly name: string,
    readonly primaryKey: string,
  ) {}

  private keyOf(row: T): string {
    const k = (row as Row)[this.primaryKey];
    if (k === undefined || k === null) throw new Error(`${this.name}: row has no ${this.primaryKey}`);
    return keyString(k);
  }

  toCollection(): Collection<T> {
    return new Collection(this, () => [...this.rows.values()]);
  }
  where(index: string): WhereClause<T> {
    return new WhereClause(this, index);
  }
  filter(fn: (row: T) => boolean): Collection<T> {
    return this.toCollection().filter(fn);
  }
  orderBy(index: string): Collection<T> {
    return new Collection(this, () => [...this.rows.values()], [], { index, reverse: false });
  }
  toArray(): Promise<T[]> {
    return this.toCollection().toArray();
  }
  count(): Promise<number> {
    return Promise.resolve(this.rows.size);
  }
  each(fn: (row: T) => void | Promise<void>): Promise<void> {
    return this.toCollection().each(fn);
  }
  map<R>(fn: (row: T) => R): Promise<R[]> {
    return this.toArray().then((a) => a.map(fn));
  }

  async get(key: Key | undefined | null): Promise<T | undefined> {
    if (key === undefined || key === null) return undefined;
    const r = this.rows.get(keyString(key));
    return r === undefined ? undefined : clone(r);
  }
  async bulkGet(keys: Key[]): Promise<(T | undefined)[]> {
    return Promise.all(keys.map((k) => this.get(k)));
  }

  async put(row: T): Promise<string> {
    const k = this.keyOf(row);
    this.db._write(this as unknown as RowStore, k, clone(row));
    return k;
  }
  async add(row: T): Promise<string> {
    const k = this.keyOf(row);
    if (this.rows.has(k)) throw new Error(`ConstraintError: ${this.name} already has key ${k}`);
    this.db._write(this as unknown as RowStore, k, clone(row));
    return k;
  }
  async bulkPut(rows: T[]): Promise<void> {
    for (const r of rows) await this.put(r);
  }
  async bulkAdd(rows: T[]): Promise<void> {
    for (const r of rows) {
      if (this.rows.has(this.keyOf(r))) throw new Error(`ConstraintError: ${this.name} already has key ${this.keyOf(r)}`);
    }
    for (const r of rows) await this.add(r);
  }
  async update(key: Key, changes: Partial<T> | ((row: T) => void)): Promise<number> {
    const cur = await this.get(key);
    if (!cur) return 0;
    if (typeof changes === 'function') changes(cur);
    else {
      for (const [f, v] of Object.entries(changes as object)) {
        if (v === undefined) delete (cur as Row)[f];
        else (cur as Row)[f] = v;
      }
    }
    this.db._write(this as unknown as RowStore, keyString(key), cur);
    return 1;
  }
  async delete(key: Key): Promise<void> {
    const k = keyString(key);
    if (this.rows.has(k)) this.db._write(this as unknown as RowStore, k, undefined);
  }
  async bulkDelete(keys: Key[]): Promise<void> {
    for (const k of keys) await this.delete(k);
  }
  async clear(): Promise<void> {
    for (const k of [...this.rows.keys()]) this.db._write(this as unknown as RowStore, k, undefined);
  }
}

/** What the store needs of a table to write to it. */
interface RowStore {
  readonly name: string;
  readonly primaryKey: string;
  readonly rows: Map<string, unknown>;
}

type Journal = { table: RowStore; key: string; before: unknown | undefined }[];

export class Minidex {
  readonly tables: RowStore[] = [];
  private listeners = new Set<() => void>();
  private pending: WriteOp[] = [];
  private journal: Journal | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushing: Promise<void> = Promise.resolve();
  private notifyScheduled = false;
  /** A write happened inside the open transaction; tell listeners when it ends. */
  private notifyAfterTxn = false;
  private backend: Backend = memoryBackend;
  private opened = false;
  private openPromise: Promise<void> | null = null;

  constructor(readonly name: string) {}

  protected define<T>(name: string, primaryKey = 'id'): Table<T> {
    const t = new Table<T>(this, name, primaryKey);
    this.tables.push(t as unknown as RowStore);
    return t;
  }
  /** A table by name, like Dexie's db.table(name). */
  table<T = unknown>(name: string): Table<T> {
    const t = this.tables.find((x) => x.name === name);
    if (!t) throw new Error(`No table named ${name}`);
    return t as unknown as Table<T>;
  }


  /** Attach storage and load every table into memory. Safe to call twice. */
  open(backend: Backend): Promise<void> {
    if (this.openPromise) return this.openPromise;
    this.backend = backend;
    this.openPromise = (async () => {
      const data = await backend.load();
      for (const t of this.tables) {
        t.rows.clear();
        for (const row of data[t.name] ?? []) t.rows.set(keyString((row as Row)[t.primaryKey]), row);
      }
      this.opened = true;
      this.notify();
    })();
    return this.openPromise;
  }

  get isOpen(): boolean {
    return this.opened;
  }

  /** Internal: every write goes through here. `value` undefined means delete. */
  _write(t: RowStore, key: string, value: unknown): void {
    if (this.journal) this.journal.push({ table: t, key, before: t.rows.get(key) });
    if (value === undefined) {
      t.rows.delete(key);
      this.pending.push({ type: 'delete', table: t.name, key });
    } else {
      t.rows.set(key, value);
      this.pending.push({ type: 'put', table: t.name, key, value });
    }
    if (!this.journal) this.scheduleFlush();
    this.scheduleNotify();
  }

  /**
   * Run `fn` atomically. Accepts Dexie's signatures:
   * transaction('rw', t1, t2, fn) and transaction('rw', [t1, t2], fn).
   */
  async transaction<R>(_mode: string, ...args: unknown[]): Promise<R> {
    const fn = args[args.length - 1] as () => Promise<R> | R;
    if (this.journal) return fn(); // nested: join the outer one
    this.journal = [];
    const pendingBefore = this.pending.length;
    try {
      const result = await fn();
      this.journal = null;
      this.scheduleFlush();
      if (this.notifyAfterTxn) this.scheduleNotify();
      return result;
    } catch (e) {
      const journal = this.journal ?? [];
      this.journal = null;
      for (let i = journal.length - 1; i >= 0; i--) {
        const j = journal[i]!;
        if (j.before === undefined) j.table.rows.delete(j.key);
        else j.table.rows.set(j.key, j.before);
      }
      this.pending.length = pendingBefore;
      if (this.notifyAfterTxn) this.scheduleNotify();
      throw e;
    }
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, 0);
  }

  /** Write everything queued so far to storage. Resolves once it is saved. */
  flush(): Promise<void> {
    if (this.journal) return this.flushing;
    const batch = this.pending.splice(0);
    if (batch.length === 0) return this.flushing;
    this.flushing = this.flushing.then(() => this.backend.write(batch)).catch((e) => {
      console.error('[minidex] write failed', e);
    });
    return this.flushing;
  }

  private scheduleNotify(): void {
    // Inside a transaction, wait for it to end instead of re-queueing a
    // microtask over and over, which kept the CPU busy for the whole transaction.
    if (this.journal) {
      this.notifyAfterTxn = true;
      return;
    }
    this.notifyAfterTxn = false;
    if (this.notifyScheduled) return;
    this.notifyScheduled = true;
    queueMicrotask(() => {
      this.notifyScheduled = false;
      if (this.journal) this.notifyAfterTxn = true;
      else this.notify();
    });
  }

  private notify(): void {
    for (const l of [...this.listeners]) l();
  }

  /** Called after any committed change. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Factory reset: empty every table here and in storage. */
  async deleteAll(): Promise<void> {
    await this.flush();
    for (const t of this.tables) t.rows.clear();
    this.pending.length = 0;
    await this.backend.clearAll();
    this.notify();
  }
}
