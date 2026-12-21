import { describe, expect, it } from 'vitest';
import { color, palette } from './tokens';

describe('tokens', () => {
  it('gives every scheme and accent the same token names', () => {
    const names = Object.keys(palette('light', 'indigo')).sort();
    for (const scheme of ['light', 'dark'] as const)
      for (const accent of ['indigo', 'ocean', 'violet', 'magenta', 'graphite'] as const)
        expect(Object.keys(palette(scheme, accent)).sort()).toEqual(names);
  });
  it('turns a token into an hsla colour', () => {
    expect(color(palette('light', 'indigo'), 'primary')).toBe('hsla(246, 69%, 54.5%, 1)');
  });
});
