import { openDatabaseAsync } from "expo-sqlite";

/**
 * In a browser SQLite runs in a worker that loads in the background. Opening
 * the database once the slow way waits for it; after that the app's quick
 * (synchronous) calls work as they do on a phone.
 */
export function prepareStorage(): Promise<void> | null {
  return (async () => {
    const db = await openDatabaseAsync("fairshare.db");
    await db.closeAsync();
  })();
}
