/**
 * The page clock's next value: the current time once `stepMs` has passed, the
 * calendar day is no longer the same, or the phone's clock went back; otherwise
 * the old value, so the page doesn't redraw for nothing.
 */
export function nextClock(prev: number, current: number, stepMs: number): number {
  if (current < prev || current - prev >= stepMs) return current;
  return new Date(prev).toDateString() === new Date(current).toDateString() ? prev : current;
}

/** Milliseconds from `now` until just after the next local midnight. */
export function msToMidnight(now: number): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now + 50;
}
