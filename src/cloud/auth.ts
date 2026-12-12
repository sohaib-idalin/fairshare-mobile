import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';
import { getSupabase } from './client';
import { isCloudConfigured } from './config';

export interface CloudUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

type AuthStatus = 'unconfigured' | 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: AuthStatus;
  user: CloudUser | null;
}

/** The signed-in account. Google is the only sign-in method, as on the web app. */
export const useAuth = create<AuthState>(() => ({
  status: isCloudConfigured() ? 'loading' : 'unconfigured',
  user: null,
}));

type Listener = (user: CloudUser | null, previous: CloudUser | null) => void;
const listeners = new Set<Listener>();
/** Runs on every sign-in and sign-out (after the store updates). */
export function onAuthChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function toUser(u: { id: string; email?: string | null; user_metadata?: Record<string, unknown> }): CloudUser {
  const md = u.user_metadata ?? {};
  const pick = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const name = pick(md.full_name) ?? pick(md.name) ?? u.email?.split('@')[0] ?? '';
  const avatar = typeof md.avatar_url === 'string' ? md.avatar_url : undefined;
  return { id: u.id, email: u.email ?? '', name, ...(avatar ? { avatarUrl: avatar } : {}) };
}

function setUser(user: CloudUser | null): void {
  const previous = useAuth.getState().user;
  if (previous?.id === user?.id && useAuth.getState().status !== 'loading') return;
  useAuth.setState({ status: user ? 'signedIn' : 'signedOut', user });
  for (const fn of listeners) fn(user, previous);
}

let started = false;
/** Restores the session (and, on web, finishes a Google redirect) once at startup. */
export async function initAuth(): Promise<void> {
  if (started || !isCloudConfigured()) return;
  started = true;
  try {
    const sb = await getSupabase();
    sb.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? toUser(session.user) : null);
    });
    const { data } = await sb.auth.getSession();
    setUser(data.session?.user ? toUser(data.session.user) : null);
  } catch {
    useAuth.setState({ status: 'signedOut', user: null });
  }
}

/** Where Google sends people back to. On the phone this is fairshare://auth/callback. */
const RETURN_KEY = 'fs-after-signin';

/** Where to go after a web sign-in (only paths inside the app). Read once. */
export function takeReturnPath(): string | null {
  const p = globalThis.sessionStorage?.getItem(RETURN_KEY) ?? null;
  globalThis.sessionStorage?.removeItem(RETURN_KEY);
  return p && p.startsWith('/') && !p.startsWith('//') ? p : null;
}

export function authRedirectUrl(): string {
  return Platform.OS === 'web' ? `${(globalThis as { location?: { origin: string } }).location?.origin ?? ''}/auth/callback` : Linking.createURL('auth/callback');
}

/**
 * Sign in with Google through Supabase. On the web this is the same redirect as
 * the web app. On the phone it opens Google in an in-app browser tab and comes
 * back to the app with a one-time code, which is swapped for a session here.
 * Returns false when the person closed the browser without signing in.
 */
export async function signInWithGoogle(returnTo?: string): Promise<boolean> {
  const sb = await getSupabase();
  const redirectTo = authRedirectUrl();
  if (Platform.OS === 'web') {
    // The callback page sends the person back here after Google.
    if (returnTo) globalThis.sessionStorage?.setItem(RETURN_KEY, returnTo);
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) throw error;
    return true;
  }
  const { data, error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  if (!data.url) throw new Error('Google sign-in could not start.');
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;
  const params = new URL(result.url).searchParams;
  const fail = params.get('error_description') ?? params.get('error');
  if (fail) throw new Error(fail);
  const code = params.get('code');
  if (!code) throw new Error('Google sign-in did not finish. Try again.');
  const { error: exchangeError } = await sb.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return true;
}

export async function signOut(): Promise<void> {
  const sb = await getSupabase();
  await sb.auth.signOut({ scope: 'local' });
  setUser(null);
}
