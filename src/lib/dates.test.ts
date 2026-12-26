import { describe, expect, it } from 'vitest';
import { dayLabel, humaneDate, relativeTime } from './dates';
import { nextClock } from './clock';

// Labels are worked out against a page's clock, which can lag the real time
// (a tab built earlier, or the app left open overnight). These pin down that
// the clock passed in is the one used, and when the clock moves.

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe('date labels use the clock they are given', () => {
  it('says Today for an expense dated today, not Tomorrow, once the clock has moved past midnight', () => {
    const lastNight = at(2026, 12, 25, 23, 50);
    const thisMorning = at(2026, 12, 26, 0, 5);
    expect(humaneDate('2026-12-26', lastNight)).toBe('Tomorrow');
    expect(humaneDate('2026-12-26', thisMorning)).toBe('Today');
  });

  it('moves an entry from "just now" to minutes ago as the clock moves', () => {
    const added = at(2026, 12, 26, 9, 0);
    expect(relativeTime(added, added + 10_000)).toBe('just now');
    expect(relativeTime(added, added + 20 * 60_000)).toBe('20m ago');
  });

  it('heads yesterday as Yesterday after midnight', () => {
    const entry = '2026-12-25';
    expect(dayLabel(entry, at(2026, 12, 25, 23, 59))).toBe('Today');
    expect(dayLabel(entry, at(2026, 12, 26, 0, 1))).toBe('Yesterday');
  });
});

describe('the page clock', () => {
  const step = 60_000;
  it('stays put within a minute on the same day, so the page does not redraw', () => {
    const prev = at(2026, 12, 26, 9, 0);
    expect(nextClock(prev, prev + 30_000, step)).toBe(prev);
  });
  it('moves once a minute has passed', () => {
    const prev = at(2026, 12, 26, 9, 0);
    expect(nextClock(prev, prev + step, step)).toBe(prev + step);
  });
  it('moves at once when the day changes, even within a minute', () => {
    const prev = at(2026, 12, 25, 23, 59) + 30_000; // 23:59:30
    expect(nextClock(prev, prev + 29_000, step)).toBe(prev); // 23:59:59, same day
    const justAfterMidnight = at(2026, 12, 26, 0, 0) + 10; // 30 seconds later
    expect(nextClock(prev, justAfterMidnight, step)).toBe(justAfterMidnight);
  });
});
