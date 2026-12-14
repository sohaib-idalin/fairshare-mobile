import { AppState, Platform } from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cloudConfig, isCloudConfigured } from './config';

/**
 * The Supabase client, loaded on first use so the Local-only app never pays
 * for it. Sessions use the PKCE flow and live in expo-sqlite's localStorage,
 * a file only this app can read (in a browser, the site's own localStorage). Tokens refresh only while the app is open.
 */
let clientPromise: Promise<SupabaseClient> | null = null;

export function getSupabase(): Promise<SupabaseClient> {
  if (!isCloudConfigured()) return Promise.reject(new Error('Cloud sync is not set up in this build.'));
  clientPromise ??= (async () => {
    const web = Platform.OS === 'web';
    // A browser has URL and localStorage of its own; a phone gets them here.
    if (!web) {
      await import('react-native-url-polyfill/auto');
      await import('expo-sqlite/localStorage/install');
    }
    const { createClient, processLock } = await import('@supabase/supabase-js');
    const sb = createClient(cloudConfig.url, cloudConfig.anonKey, {
      auth: {
        flowType: 'pkce',
        storage: globalThis.localStorage,
        persistSession: true,
        autoRefreshToken: true,
        // In a browser, Google sends the person back to /auth/callback with a
        // code in the address, which the client swaps for a session.
        detectSessionInUrl: web,
        storageKey: 'fairshare.auth',
        lock: processLock,
      },
      realtime: { params: { eventsPerSecond: 5 } },
    });
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void sb.auth.startAutoRefresh();
      else void sb.auth.stopAutoRefresh();
    });
    return sb;
  })();
  return clientPromise;
}

/** An error from an RPC, with the server's FS_* code kept for the UI. */
export class CloudError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = 'CloudError';
  }
}

/** True for errors that mean "no connection", as opposed to "the server said no". */
export function isNetworkError(e: unknown): boolean {

  const msg = e instanceof Error ? e.message : String(e);
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout/i.test(msg);
}

/** Calls a Postgres function and turns its error into a CloudError. */
export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const sb = await getSupabase();
  const { data, error } = (await sb.rpc(name, args)) as { data: unknown; error: { message: string; code?: string } | null };
  if (error) {
    const fs = /FS_[A-Z_]+/.exec(error.message)?.[0];
    const text = error.message.replace(/^FS_[A-Z_]+:\s*/, '');
    if (!fs && isNetworkError(error)) throw new CloudError('You’re offline.', 'NETWORK');
    throw new CloudError(text, fs ?? error.code ?? 'UNKNOWN');
  }
  return data as T;
}
