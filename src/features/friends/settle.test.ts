import { describe, expect, it } from 'vitest';
import { settleRowState } from './settle';

describe('settle sheet amount checks', () => {
  it('reads a normal amount', () => {
    expect(settleRowState('30.55', 'USD', 10000)).toEqual({ minor: 3055, over: false });
  });
  it('refuses letters with a message', () => {
    expect(settleRowState('abc', 'USD', 10000).error).toMatch(/number/);
  });
  it('refuses zero, empty and negative', () => {
    expect(settleRowState('0', 'USD', 10000).error).toBeTruthy();
    expect(settleRowState('', 'USD', 10000).error).toBeTruthy();
    expect(settleRowState('-5', 'USD', 10000).error).toBeTruthy();
  });
  it('flags paying more than the balance', () => {
    expect(settleRowState('500', 'USD', -10000).over).toBe(true);
  });
});

describe('settle sheet starting values', () => {
  it('includes every open currency at its full amount', async () => {
    const { settleSeed } = await import('./settle');
    expect(settleSeed({ USD: -1250, EUR: 300, MAD: 0 })).toEqual({ amounts: { USD: '12.50', EUR: '3.00' }, included: { USD: true, EUR: true } });
  });
});
