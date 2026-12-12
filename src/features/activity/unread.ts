import { useLiveRead } from '@/data/useData';
import { db } from '@/data/db';
import { getLastSeen } from '@/data/activity';

/** How many activity entries came in since the Activity tab was last opened. */
export function useUnreadActivity(): number {
  return useLiveRead(
    () => {
      const seen = getLastSeen();
      return db.activity.allSync().filter((a) => a.ts > seen).length;
    },
    ['activity', 'meta'],
    'unread',
  );
}
