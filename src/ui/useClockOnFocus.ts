import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

/**
 * The time, refreshed when the page comes into view if `stepMs` or more has
 * passed. A tab can be built well before it's first opened, so "just now" or
 * "Today" worked out then would be stale; within the step nothing redraws.
 */
export function useClockOnFocus(stepMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setNow((n) => (Date.now() - n >= stepMs ? Date.now() : n));
    }, [stepMs]),
  );
  return now;
}
