import { getRandomValues } from 'expo-crypto';
import { openDatabaseSync } from 'expo-sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { Directory, File, Paths } from 'expo-file-system';
import * as schema from '@/data/schema';
import { openStore, type SqliteDb } from '@/data/store';
import { setAttachmentFiles } from '@/data/attachments';
import { setDeviceId, uuidv7 } from '@/domain/ids';
import { registerCustomCategories } from '@/domain/categories';
import { subscribe } from '@/data/changes';
import { isCloudConfigured } from '@/cloud/config';
import { initAuth, onAuthChange } from '@/cloud/auth';
import { initSync } from '@/sync/controller';

/**
 * Everything that must happen once, before the first screen reads data:
 * secure random numbers for ids, the phone's database file (brought up to the
 * newest schema), this install's id, and the folder attachments are kept in.
 * All of it is synchronous, so the first screen already has its data.
 */
let started = false;

export function startApp(): void {
  if (started) return;
  started = true;

  const g = globalThis as { crypto?: { getRandomValues?: unknown } };
  if (!g.crypto) (g as { crypto: object }).crypto = {};
  if (!g.crypto!.getRandomValues) g.crypto!.getRandomValues = getRandomValues;

  const sqlite = openDatabaseSync('fairshare.db');
  sqlite.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF;');
  const store = openStore(drizzle(sqlite, { schema }) as unknown as SqliteDb);

  const idRow = store.meta.getSync('deviceId');
  if (typeof idRow?.value === 'string') setDeviceId(idRow.value);
  else {
    const id = uuidv7();
    store.meta.putSync({ key: 'deviceId', value: id });
    setDeviceId(id);
  }

  // Custom categories live in the database; the pickers read them from a
  // registry so getCategory() stays synchronous. Keep it current.
  const loadCategories = () => registerCustomCategories(store.customCategories.allSync());
  loadCategories();
  subscribe((tables) => {
    if (tables.has('customCategories')) loadCategories();
  });

  const folder = new Directory(Paths.document, 'attachments');
  setAttachmentFiles({
    keep: async (sourceUri, id) => {
      if (!folder.exists) folder.create({ intermediates: true });
      const target = new File(folder, id);
      await new File(sourceUri).copy(target);
      return target.uri;
    },
    remove: async (uri) => {
      const f = new File(uri);
      if (f.exists) f.delete();
    },
  });

  // Sign-in and sync. The cloud client loads only on a phone that has signed
  // in before; a phone that never signs in never pays for it.
  if (isCloudConfigured()) {
    onAuthChange((user) => store.meta.putSync({ key: 'cloud.used', value: !!user }));
    initSync();
    if (store.meta.getSync('cloud.used')?.value === true) void initAuth();
  }
}
