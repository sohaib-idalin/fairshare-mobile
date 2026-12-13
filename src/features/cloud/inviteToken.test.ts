import { describe, expect, it } from 'vitest';
import { inviteToken } from './inviteToken';

describe('inviteToken', () => {
  it('reads the token from a web link, an app link or on its own', () => {
    expect(inviteToken('https://fair-share-lac.vercel.app/join/AbC_123-xyz')).toBe('AbC_123-xyz');
    expect(inviteToken('  fairshare://join/AbC_123-xyz?x=1 ')).toBe('AbC_123-xyz');
    expect(inviteToken('AbC_123-xyz')).toBe('AbC_123-xyz');
  });
  it('turns away text that is not an invite', () => {
    expect(inviteToken('')).toBeNull();
    expect(inviteToken('hello there')).toBeNull();
    expect(inviteToken('https://example.com/other/abc')).toBeNull();
  });
});
