import { describe, expect, it } from 'vitest';
import { avatarColor, hsla, initials } from './avatarColor';

describe('avatar', () => {
  it('makes initials like the web app', () => {
    expect(initials('Karim Benali')).toBe('KB');
    expect(initials('sara')).toBe('SA');
    expect(initials('  ')).toBe('?');
  });
  it('gives the same colour for the same name', () => {
    expect(avatarColor('Karim')).toBe(avatarColor(' karim '));
    expect(avatarColor('Karim', '1 2% 3%')).toBe('1 2% 3%');
  });
  it('writes hsla', () => expect(hsla('245 70% 60%', 0.2)).toBe('hsla(245, 70%, 60%, 0.2)'));
});
