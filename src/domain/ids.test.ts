import { describe, expect, it } from 'vitest';
import { uuidv7 } from './ids';

describe('uuidv7', () => {
  it('ids made in the same millisecond sort in the order they were made', () => {
    const t = Date.now() + 60_000;
    const made = Array.from({ length: 50 }, () => uuidv7(t));
    expect([...made].sort()).toEqual(made);
    expect(new Set(made).size).toBe(50);
  });
  it('keeps the timestamp in the first 48 bits', () => {
    const t = Date.now() + 120_000;
    const id = uuidv7(t);
    expect(parseInt(id.replace(/-/g, '').slice(0, 12), 16)).toBe(t);
    expect(id[14]).toBe('7');
  });
});
