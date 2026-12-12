import { describe, it, expect } from 'vitest';
import { normalizeName, findNameConflict, isNameTaken, uniqueName, type Named } from './names';

const rows = (...names: string[]): Named[] => names.map((name, i) => ({ id: `id${i}`, name }));

describe('normalizeName', () => {
  it('ignores case', () => {
    expect(normalizeName('Sara')).toBe(normalizeName('sara'));
    expect(normalizeName('SARA')).toBe(normalizeName('sArA'));
  });

  it('ignores surrounding and repeated whitespace', () => {
    expect(normalizeName('  Sara  ')).toBe(normalizeName('Sara'));
    expect(normalizeName('Sara   M')).toBe(normalizeName('Sara M'));
    expect(normalizeName('Sara\tM')).toBe(normalizeName('Sara M'));
  });

  it('treats visually identical Unicode forms as equal', () => {
    // "é" as one code point vs "e" + combining acute — indistinguishable on screen.
    expect(normalizeName('Chloé')).toBe(normalizeName('Chloé'));
  });

  it('keeps genuinely different names apart', () => {
    expect(normalizeName('Sara')).not.toBe(normalizeName('Sarah'));
  });
});

describe('findNameConflict', () => {
  it('finds a match regardless of case and spacing', () => {
    expect(findNameConflict(rows('Sara'), '  sara ')?.name).toBe('Sara');
  });

  it('returns undefined when the name is free', () => {
    expect(findNameConflict(rows('Sara', 'Youssef'), 'Karim')).toBeUndefined();
  });

  it('excludes the row being renamed, so saving your own name is allowed', () => {
    const list = rows('Sara', 'Youssef');
    expect(findNameConflict(list, 'Sara', 'id0')).toBeUndefined();
    expect(findNameConflict(list, 'Youssef', 'id0')?.name).toBe('Youssef');
  });

  it('ignores tombstoned rows, so a deleted name is reusable', () => {
    const list: Named[] = [{ id: 'a', name: 'Sara', deletedAt: '2026-01-01T00:00:00Z' }];
    expect(findNameConflict(list, 'Sara')).toBeUndefined();
  });

  it('treats an empty or blank name as no conflict — length is validated separately', () => {
    expect(findNameConflict(rows('Sara'), '   ')).toBeUndefined();
  });
});

describe('isNameTaken', () => {
  it('mirrors findNameConflict as a boolean', () => {
    expect(isNameTaken(rows('Sara'), 'SARA')).toBe(true);
    expect(isNameTaken(rows('Sara'), 'Karim')).toBe(false);
  });
});

describe('uniqueName', () => {
  it('returns the name unchanged when it is free', () => {
    expect(uniqueName(rows('Sara'), 'Karim')).toBe('Karim');
  });

  it('suffixes (2) on the first clash', () => {
    expect(uniqueName(rows('Sara'), 'Sara')).toBe('Sara (2)');
  });

  it('keeps counting past existing suffixes', () => {
    expect(uniqueName(rows('Sara', 'Sara (2)', 'Sara (3)'), 'Sara')).toBe('Sara (4)');
  });

  it('matches case-insensitively when deciding to suffix', () => {
    expect(uniqueName(rows('sara'), 'Sara')).toBe('Sara (2)');
  });

  it('falls back to a placeholder for an empty name', () => {
    expect(uniqueName(rows(), '   ')).toBe('Untitled');
  });

  it('never returns a name that is still taken', () => {
    const list = rows('A', 'A (2)', 'A (3)', 'A (4)');
    const out = uniqueName(list, 'A');
    expect(isNameTaken(list, out)).toBe(false);
  });
});
