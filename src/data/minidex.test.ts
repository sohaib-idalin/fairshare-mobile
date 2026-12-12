import { beforeEach, describe, expect, it } from 'vitest';
import { Minidex, type Backend, type Table, type WriteOp } from './minidex';

interface Row { id: string; groupId?: string; kind?: string; ts?: number; n?: number }

class TestDB extends Minidex {
  items: Table<Row> = this.define('items');
  meta: Table<{ key: string; value: unknown }> = this.define('meta', 'key');
}

function recordingBackend(initial: Record<string, unknown[]> = {}) {
  const batches: WriteOp[][] = [];
  const backend: Backend = {
    load: async () => initial,
    write: async (b) => void batches.push(b),
    clearAll: async () => {},
  };
  return { backend, batches };
}

describe('minidex', () => {
  let db: TestDB;
  beforeEach(() => {
    db = new TestDB('t');
  });

  it('loads rows from the backend', async () => {
    const { backend } = recordingBackend({ items: [{ id: 'a' }, { id: 'b' }] });
    await db.open(backend);
    expect(await db.items.count()).toBe(2);
    expect(db.isOpen).toBe(true);
  });

  it('put/get return copies, so callers cannot change the store by accident', async () => {
    await db.items.put({ id: 'a', n: 1 });
    const got = (await db.items.get('a'))!;
    got.n = 99;
    expect((await db.items.get('a'))!.n).toBe(1);
  });

  it('add refuses a key that exists', async () => {
    await db.items.add({ id: 'a' });
    await expect(db.items.add({ id: 'a' })).rejects.toThrow(/ConstraintError/);
  });

  it('where equals / anyOf / above and compound indexes', async () => {
    await db.items.bulkPut([
      { id: '1', groupId: 'g1', kind: 'x', ts: 5 },
      { id: '2', groupId: 'g1', kind: 'y', ts: 10 },
      { id: '3', groupId: 'g2', kind: 'x', ts: 15 },
    ]);
    expect((await db.items.where('groupId').equals('g1').toArray()).map((r) => r.id)).toEqual(['1', '2']);
    expect(await db.items.where('groupId').anyOf(['g2']).primaryKeys()).toEqual(['3']);
    expect(await db.items.where('ts').above(5).count()).toBe(2);
    expect(await db.items.where('[groupId+kind]').equals(['g1', 'y']).primaryKeys()).toEqual(['2']);
    expect(await db.items.where('[groupId+kind]').anyOf([['g1', 'x'], ['g2', 'x']]).count()).toBe(2);
  });

  it('orderBy, reverse, limit, sortBy', async () => {
    await db.items.bulkPut([{ id: 'a', ts: 3 }, { id: 'b', ts: 1 }, { id: 'c', ts: 2 }]);
    expect(await db.items.orderBy('ts').primaryKeys()).toEqual(['b', 'c', 'a']);
    expect(await db.items.orderBy('ts').reverse().limit(2).primaryKeys()).toEqual(['a', 'c']);
    expect((await db.items.toCollection().sortBy('ts')).map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });

  it('update drops fields set to undefined, like Dexie', async () => {
    await db.items.put({ id: 'a', kind: 'x', n: 1 });
    await db.items.update('a', { kind: undefined, n: 2 } as unknown as Partial<Row>);
    expect(await db.items.get('a')).toEqual({ id: 'a', n: 2 });
  });

  it('modify and delete on a collection', async () => {
    await db.items.bulkPut([{ id: '1', groupId: 'g' }, { id: '2', groupId: 'g' }, { id: '3', groupId: 'h' }]);
    await db.items.where('groupId').equals('g').modify((r) => { r.n = 7; });
    expect((await db.items.toArray()).map((r) => r.n ?? 0)).toEqual([7, 7, 0]);
    await db.items.where('groupId').equals('g').delete();
    expect(await db.items.count()).toBe(1);
  });

  it('a transaction that throws leaves memory and storage untouched', async () => {
    const { backend, batches } = recordingBackend();
    await db.open(backend);
    await db.items.put({ id: 'keep', n: 1 });
    await db.flush();
    batches.length = 0;
    await expect(
      db.transaction('rw', db.items, async () => {
        await db.items.put({ id: 'keep', n: 2 });
        await db.items.add({ id: 'new' });
        await db.items.delete('keep');
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await db.items.toArray()).toEqual([{ id: 'keep', n: 1 }]);
    await db.flush();
    expect(batches).toEqual([]);
  });

  it('a committed transaction is saved as one batch', async () => {
    const { backend, batches } = recordingBackend();
    await db.open(backend);
    await db.transaction('rw', [db.items, db.meta], async () => {
      await db.items.put({ id: 'a' });
      await db.meta.put({ key: 'k', value: 1 });
    });
    await db.flush();
    expect(batches).toHaveLength(1);
    expect(batches[0]!.map((o) => o.type + ':' + o.table)).toEqual(['put:items', 'put:meta']);
  });

  it('notifies subscribers once per burst of writes', async () => {
    let calls = 0;
    db.subscribe(() => calls++);
    await Promise.all([db.items.put({ id: 'a' }), db.items.put({ id: 'b' })]);
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toBe(1);
  });

  it('waits for a transaction to end before notifying, without spinning', async () => {
    let calls = 0;
    db.subscribe(() => calls++);
    let ticks = 0;
    const timer = setInterval(() => ticks++, 1);
    await db.transaction('rw', db.items, async () => {
      await db.items.put({ id: 'a' });
      // A real wait inside the transaction: timers must still run meanwhile.
      await new Promise((r) => setTimeout(r, 20));
      expect(calls).toBe(0);
      await db.items.put({ id: 'b' });
    });
    clearInterval(timer);
    await new Promise((r) => setTimeout(r, 0));
    expect(ticks).toBeGreaterThan(0);
    expect(calls).toBe(1);
  });
});

