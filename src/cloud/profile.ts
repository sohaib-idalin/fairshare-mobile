import { useAuth } from './auth';
import { getSupabase } from './client';

/** The name others see in invites and notifications. */
export async function syncProfileName(name: string): Promise<void> {
  const uid = useAuth.getState().user?.id;
  if (!uid || !name.trim()) return;
  const sb = await getSupabase();
  await sb.from('profiles').update({ display_name: name.trim().slice(0, 60) }).eq('uid', uid);
}
