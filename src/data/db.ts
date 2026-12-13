import { store, type Store } from './store';

/**
 * `db` for the repositories ported from the web app: the open Store, looked
 * up on each use so tests can swap databases.
 */
export const db: Store = new Proxy({} as Store, {
  get: (_t, key) => {
    const s = store() as unknown as Record<string | symbol, unknown>;
    const v = s[key];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(s) : v;
  },
});

/** The web app's name for the database type, kept for ported code. */
export type FairShareDB = Store;
