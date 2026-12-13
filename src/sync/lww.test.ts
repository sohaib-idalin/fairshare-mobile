import { describe, expect, it } from 'vitest';
import { lwwAccept, type LwwRow } from './lww';

const row = (o: Partial<LwwRow> = {}): LwwRow => ({
  updated_at: 100,
  rev: 1,
  deleted_at: null,
  server_updated_at: '2026-12-11T10:00:00.000Z',
  last_edited_by: { device_id: 'a' },
  ...o,
});

describe('lwwAccept', () => {
  it('fast-forwards when the writer saw the latest version, even with an older clock', () => {
    expect(lwwAccept(row({ updated_at: 500 }), '2026-12-11T10:00:00.000+00:00', row({ updated_at: 1 }))).toBe(true);
  });
  it('lets a newer clock win a concurrent edit and an older one lose', () => {
    const base = '2026-12-11T09:00:00.000Z';
    expect(lwwAccept(row(), base, row({ updated_at: 101 }))).toBe(true);
    expect(lwwAccept(row(), base, row({ updated_at: 99 }))).toBe(false);
  });
  it('lets a delete beat a concurrent edit both ways round', () => {
    expect(lwwAccept(row({ updated_at: 900 }), null, row({ updated_at: 1, deleted_at: 'x' }))).toBe(true);
    expect(lwwAccept(row({ deleted_at: 'x' }), null, row({ updated_at: 900 }))).toBe(false);
  });
  it('breaks ties by rev, then by device id', () => {
    expect(lwwAccept(row(), null, row({ rev: 2 }))).toBe(true);
    expect(lwwAccept(row({ rev: 2 }), null, row())).toBe(false);
    expect(lwwAccept(row(), null, row({ last_edited_by: { device_id: 'b' } }))).toBe(true);
    expect(lwwAccept(row({ last_edited_by: { device_id: 'b' } }), null, row())).toBe(false);
  });
});
