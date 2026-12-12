import { describe, expect, it } from 'vitest';
import { routeForUrl } from './pushRoute';

describe('routeForUrl', () => {
  it('opens a group, also from an expense link', () => {
    expect(routeForUrl('/groups/abc-123')).toEqual({ pathname: '/group/[id]', params: { id: 'abc-123' } });
    expect(routeForUrl('/groups/g1/expense/e9')).toEqual({ pathname: '/group/[id]', params: { id: 'g1' } });
  });
  it('opens a shared friend by pair id', () => {
    expect(routeForUrl('/friends/p_42')).toEqual({ pathname: '/friend/[id]', params: { id: 'p_42' } });
  });
  it('ignores anything else', () => {
    expect(routeForUrl(undefined)).toBeNull();
    expect(routeForUrl('/settings')).toBeNull();
    expect(routeForUrl('https://example.com/groups/x')).toBeNull();
  });
});
