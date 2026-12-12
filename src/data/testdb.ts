import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';
import { openStore, type SqliteDb } from './store';

/** A fresh in-memory database with the app's migrations applied, for tests. */
export function openTestStore() {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema }) as unknown as SqliteDb;
  return openStore(db);
}
