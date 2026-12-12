import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { getSupabase } from './client';
import { isCloudConfigured } from './config';
import { onAuthChange, useAuth } from './auth';
import { deviceName } from './device';
import { routeForUrl } from './pushRoute';
import { useSettings } from '@/state/settings';

/**
 * Push notifications for shared friends and groups, through Firebase Cloud
 * Messaging on Android. The server queues a notification for everyone but the
 * person who made the change; the send-push Edge Function delivers it to each
 * registered phone (push_devices) as well as to web browsers.
 */
export type PushPref = 'expenses' | 'payments' | 'comments' | 'joins';
export const PUSH_PREFS: { key: PushPref; label: string; hint: string }[] = [
  { key: 'expenses', label: 'Group expenses', hint: 'Added, edited or deleted by someone else' },
  { key: 'payments', label: 'Shared friend payments', hint: 'When a shared friend adds or changes a payment' },
  { key: 'comments', label: 'Comments', hint: 'New comments on expenses' },
  { key: 'joins', label: 'People joining', hint: 'Someone joins a group or links with you' },
];

const CHANNEL = 'default';

/** Phones only: the web app keeps its own Web Push. */
export function pushSupported(): boolean {
  return isCloudConfigured() && Platform.OS === 'android';
}

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Shared activity',
    importance: AndroidImportance.DEFAULT,
  });
}

async function deviceToken(): Promise<string> {
  const t = await Notifications.getDevicePushTokenAsync();
  return String(t.data);
}

async function register(token: string): Promise<void> {
  const sb = await getSupabase();
  const { error } = await sb.rpc('fs_register_push_device', {
    p_token: token,
    p_platform: Platform.OS,
    p_device_name: deviceName(),
  });
  if (error) throw new Error(error.message);
}

/** Asks for permission (only ever from a tap) and registers this phone. */
export async function enablePush(): Promise<void> {
  if (!pushSupported()) throw new Error('Notifications aren’t available on this device yet.');
  if (!useAuth.getState().user) throw new Error('Sign in with Google first.');
  await ensureChannel();
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) throw new Error('Notifications are turned off for FairShare in your phone’s settings.');
  await register(await deviceToken());
  useSettings.getState().set({ pushEnabled: true });
}

/** Stops notifications to this phone. Safe to call when they are already off. */
export async function disablePush(): Promise<void> {
  useSettings.getState().set({ pushEnabled: false });
  await forgetThisDevice();
}

/** Removes this phone from the account's list; call before signing out. */
export async function forgetThisDevice(): Promise<void> {
  if (!pushSupported() || !useAuth.getState().user) return;
  try {
    const token = await deviceToken();
    const sb = await getSupabase();
    await sb.from('push_devices').delete().eq('token', token);
  } catch {
    // Offline or never registered: the server drops dead tokens on its own.
  }
}

export async function getPushPrefs(): Promise<Record<PushPref, boolean>> {
  const sb = await getSupabase();
  const { data } = await sb.from('profiles').select('prefs').maybeSingle();
  const push = (data as { prefs?: { push?: Partial<Record<PushPref, boolean>> } } | null)?.prefs?.push ?? {};
  return { expenses: push.expenses ?? true, payments: push.payments ?? true, comments: push.comments ?? true, joins: push.joins ?? true };
}

export async function setPushPref(key: PushPref, on: boolean): Promise<void> {
  const uid = useAuth.getState().user?.id;
  if (!uid) return;
  const sb = await getSupabase();
  const { data } = await sb.from('profiles').select('prefs').maybeSingle();
  const prefs = (data as { prefs?: Record<string, unknown> } | null)?.prefs ?? {};
  const push = { ...((prefs.push as Record<string, boolean> | undefined) ?? {}), [key]: on };
  const { error } = await sb.from('profiles').update({ prefs: { ...prefs, push } }).eq('uid', uid);
  if (error) throw new Error(error.message);
}

function open(data: Record<string, unknown> | undefined): void {
  const route = routeForUrl(data?.url);
  if (route) router.push(route);
}

let started = false;

/** Keeps the token current and opens the right page when a notification is tapped. */
export function initPush(): void {
  if (started || !pushSupported()) return;
  started = true;
  const refresh = () => {
    if (!useSettings.getState().pushEnabled || !useAuth.getState().user) return;
    void (async () => {
      const perm = await Notifications.getPermissionsAsync();
      if (perm.granted) await register(await deviceToken());
    })().catch(() => undefined);
  };
  Notifications.addPushTokenListener(() => refresh());
  Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
  onAuthChange((user) => {
    if (user) refresh();
  });
  refresh();
  const last = Notifications.getLastNotificationResponse();
  if (last) {
    open(last.notification.request.content.data);
    Notifications.clearLastNotificationResponse();
  }
}
