import { Platform } from 'react-native';
import { Directory, Paths } from 'expo-file-system';
import { db } from './db';
import { useSettings } from '@/state/settings';

/**
 * Factory reset: every table, every receipt file and every setting go back to
 * a brand-new install. Signs out too, so no synced data comes straight back.
 */
export async function resetApp(): Promise<void> {
  try {
    const { useAuth, signOut } = await import('@/cloud/auth');
    if (useAuth.getState().user) {
      const { forgetThisDevice } = await import('@/cloud/push');
      await forgetThisDevice().catch(() => undefined);
      await signOut().catch(() => undefined);
    }
  } catch {
    // Signing out is best effort; the local wipe still runs.
  }
  await db.deleteAll();
  if (Platform.OS !== 'web') {
    for (const name of ['attachments', 'exports']) {
      try {
        const dir = new Directory(name === 'exports' ? Paths.cache : Paths.document, name);
        if (dir.exists) dir.delete();
      } catch {
        // A folder that can't be removed holds nothing the app still points to.
      }
    }
  } else if (typeof sessionStorage !== 'undefined') {
    sessionStorage.clear();
  }
  const { set: _set, ...defaults } = useSettings.getInitialState();
  useSettings.getState().set({ ...defaults });
}
