import { describe, expect, it } from 'vitest';
import { routeForUrl } from './pushRoute';

describe('routeForUrl', () => {
  it('opens a group, or the expense an expense link names', () => {
    expect(routeForUrl('/groups/abc-123')).toEqual({ pathname: '/group/[id]', params: { id: 'abc-123' } });
    expect(routeForUrl('/groups/g1/expense/e9')).toEqual({ pathname: '/expense/[id]', params: { id: 'e9' } });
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
