import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { nextClock } from '@/lib/clock';

/**
 * The clock a page measures "just now", "Today" and "Tomorrow" against. A tab
 * can be built long before it's first opened, so the time it was built would
 * soon be wrong. While the page is on screen the clock moves every `stepMs`,
 * and at once when the page comes into view, when the app comes back to the
 * front, or when the day has changed. A hidden page doesn't redraw for it.
 */
export function usePageClock(stepMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      const tick = () => setNow((prev) => nextClock(prev, Date.now(), stepMs));
      tick();
      const timer = setInterval(tick, stepMs);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') tick();
      });
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [stepMs]),
  );
  return now;
}
