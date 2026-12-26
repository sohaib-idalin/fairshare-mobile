/**
 * The page clock's next value: the current time once `stepMs` has passed or
 * the calendar day is no longer the same, otherwise the old value, so the
 * page doesn't redraw for nothing.
 */
export function nextClock(prev: number, current: number, stepMs: number): number {
  if (current - prev >= stepMs) return current;
  return new Date(prev).toDateString() === new Date(current).toDateString() ? prev : current;
}
