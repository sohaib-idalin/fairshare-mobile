import { format, parseISO, differenceInCalendarDays, isValid } from 'date-fns';

/** Today's calendar date as YYYY-MM-DD (local). */
export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function yesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return format(d, 'yyyy-MM-dd');
}

/** Humane relative date for a YYYY-MM-DD calendar date. */
export function humaneDate(iso: string, now: Date | number = new Date()): string {
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  const diff = differenceInCalendarDays(now, d);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff === -1) return 'Tomorrow';
  if (diff > 1 && diff < 7) return `${diff} days ago`;
  return format(d, 'd MMM yyyy');
}

export function monthLabel(iso: string): string {
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, 'MMMM yyyy');
}

/** Day-level header label for grouping ledgers by day (Today / Yesterday / date). */
export function dayLabel(iso: string, now: Date | number = new Date()): string {
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  const diff = differenceInCalendarDays(now, d);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return format(d, sameYear ? 'EEE, d MMM' : 'EEE, d MMM yyyy');
}

export function exactDate(iso: string): string {
  const d = parseISO(iso);
  return isValid(d) ? format(d, 'EEEE, d MMMM yyyy') : iso;
}

/** Today as the home page's date line, like "Sunday, 13 December". */
export function todayLong(d = new Date()): string {
  return format(d, 'EEEE, d MMMM');
}

/** Relative time for an epoch-ms instant (used for "last synced / X ago"). */
export function relativeTime(ms: number, now: number = Date.now()): string {
  const diff = now - ms;
  const s = Math.round(diff / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}

/** ISO date of the start of the week containing `d`, honouring the user's week-start preference. */
export function startOfWeekISO(d: Date, weekStart: 0 | 1 | 6): string {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const delta = (copy.getDay() - weekStart + 7) % 7;
  copy.setDate(copy.getDate() - delta);
  return toISODate(copy);
}

/** ISO date of the first day of the month containing `d`. */
export function startOfMonthISO(d: Date): string {
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
