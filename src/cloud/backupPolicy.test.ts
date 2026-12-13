import { describe, expect, it } from 'vitest';
import { backupsToPrune, isBackupDue, KEEP_LATEST, fingerprint } from './backupPolicy';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe('isBackupDue', () => {
  const now = Date.UTC(2026, 11, 11, 12);
  it('never runs on manual', () => expect(isBackupDue('manual', null, now, true)).toBe(false));
  it('skips when nothing changed', () => expect(isBackupDue('hourly', now - 5 * HOUR, now, false)).toBe(false));
  it('runs the first time', () => expect(isBackupDue('weekly', null, now, true)).toBe(true));
  it('waits for the interval', () => {
    expect(isBackupDue('daily', now - 23 * HOUR, now, true)).toBe(false);
    expect(isBackupDue('daily', now - DAY, now, true)).toBe(true);
    expect(isBackupDue('hourly', now - HOUR + 1, now, true)).toBe(false);
  });
});

describe('backupsToPrune', () => {
  const now = new Date(2026, 11, 11, 18).getTime();

  it('keeps everything when there are few backups', () => {
    const list = Array.from({ length: 5 }, (_, i) => ({ id: `b${i}`, createdAt: now - i * DAY * 30, pinned: false }));
    expect(backupsToPrune(list, now)).toEqual([]);
  });

  it('keeps the newest 10, one per day for 7 days, and pinned ones', () => {
    // 30 hourly backups today, then one a day for 20 days, one pinned long ago.
    const list = [
      ...Array.from({ length: 30 }, (_, i) => ({ id: `h${i}`, createdAt: now - i * 10 * 60_000, pinned: false })),
      ...Array.from({ length: 20 }, (_, i) => ({ id: `d${i + 1}`, createdAt: now - (i + 1) * DAY, pinned: false })),
      { id: 'old-pinned', createdAt: now - 400 * DAY, pinned: true },
    ];
    const pruned = new Set(backupsToPrune(list, now));
    const kept = list.filter((b) => !pruned.has(b.id)).map((b) => b.id);
    // Newest 10 are all from today.
    for (let i = 0; i < KEEP_LATEST; i++) expect(kept).toContain(`h${i}`);
    // Days 1..6 back each keep their backup (today + 6 = 7 days).
    for (let i = 1; i <= 6; i++) expect(kept).toContain(`d${i}`);
    expect(kept).not.toContain('d7');
    expect(kept).toContain('old-pinned');
    expect(kept).toHaveLength(KEEP_LATEST + 6 + 1);
  });
});

describe('fingerprint', () => {
  it('changes when a count or edit time changes', () => {
    const a = fingerprint({ friends: { count: 2, newest: 10 }, groups: { count: 1, newest: 5 } });
    expect(fingerprint({ groups: { count: 1, newest: 5 }, friends: { count: 2, newest: 10 } })).toBe(a);
    expect(fingerprint({ friends: { count: 2, newest: 11 }, groups: { count: 1, newest: 5 } })).not.toBe(a);
  });
});
