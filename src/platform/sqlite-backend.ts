import * as SQLite from 'expo-sqlite';
import type { Backend, WriteOp } from '@/data/minidex';

/**
 * Saves the local store in SQLite: one table of (tbl, id, json) rows. On web
 * expo-sqlite runs SQLite in WebAssembly over the browser's private storage.
 */
export function sqliteBackend(name = 'fairshare.db'): Backend {
  let dbp: Promise<SQLite.SQLiteDatabase> | null = null;
  const open = () =>
    (dbp ??= (async () => {
      const db = await SQLite.openDatabaseAsync(name);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS rows (
          tbl  TEXT NOT NULL,
          id   TEXT NOT NULL,
          json TEXT NOT NULL,
          PRIMARY KEY (tbl, id)
        );
      `);
      return db;
    })());

  return {
    async load() {
      const db = await open();
      const out: Record<string, unknown[]> = {};
      const rows = await db.getAllAsync<{ tbl: string; json: string }>('SELECT tbl, json FROM rows');
      for (const r of rows) (out[r.tbl] ??= []).push(JSON.parse(r.json));
      return out;
    },
    async write(batch: WriteOp[]) {
      const db = await open();
      await db.withTransactionAsync(async () => {
        for (const op of batch) {
          if (op.type === 'put') {
            await db.runAsync('INSERT OR REPLACE INTO rows (tbl, id, json) VALUES (?, ?, ?)', op.table, op.key, JSON.stringify(op.value));
          } else if (op.type === 'delete') {
            await db.runAsync('DELETE FROM rows WHERE tbl = ? AND id = ?', op.table, op.key);
          } else {
            await db.runAsync('DELETE FROM rows WHERE tbl = ?', op.table);
          }
        }
      });
    },
    async clearAll() {
      const db = await open();
      await db.runAsync('DELETE FROM rows');
    },
  };
}
