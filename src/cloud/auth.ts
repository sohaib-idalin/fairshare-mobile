import { Platform } from 'react-native';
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

/** The signed-in account. Google is the only sign-in method (spec: Auth). */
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
/** Restores the session (and finishes a Google redirect) once at startup. */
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

/** Where Google sends people back to: fairshare://auth/callback, which Supabase allows. */
export const AUTH_REDIRECT = 'fairshare://auth/callback';

/**
 * Sign in with Google through Supabase: Google opens in an in-app browser tab
 * and comes back to the app with a one-time code, swapped for a session here.
 * Returns false when the person closed the tab without signing in.
 */
export async function signInWithGoogle(): Promise<boolean> {
  const sb = await getSupabase();
  if (Platform.OS === 'web') {
    // In a browser the whole page goes to Google and comes back to
    // /auth/callback, where the client finishes the sign-in.
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;
    return await new Promise<boolean>(() => {});
  }
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
  if (!data.url) throw new Error('Google sign-in could not start.');
  const WebBrowser = await import('expo-web-browser');
  const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
  if (result.type !== 'success') return false;
  const { code, error: fail } = readCallback(result.url);
  if (fail) throw new Error(fail);
  if (!code) throw new Error('Google sign-in did not finish. Try again.');
  const { error: exchangeError } = await sb.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return true;
}

/** The code or error in the address Google sent the person back to. */
export function readCallback(url: string): { code: string | null; error: string | null } {
  const q = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0]! : '';
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const params = new URLSearchParams(q);
  const h = new URLSearchParams(hash);
  return {
    code: params.get('code'),
    error: params.get('error_description') ?? params.get('error') ?? h.get('error_description') ?? h.get('error'),
  };
}

export async function signOut(): Promise<void> {
  const sb = await getSupabase();
  await sb.auth.signOut({ scope: 'local' });
  setUser(null);
}
