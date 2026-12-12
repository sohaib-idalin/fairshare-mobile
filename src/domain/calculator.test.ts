import { describe, it, expect } from 'vitest';
import { evaluate, evaluateToMinor, tryEvaluate } from './calculator';

describe('calculator (safe, no eval, no floats)', () => {
  it('evaluates basic arithmetic exactly', () => {
    expect(evaluate('2 + 3').toString()).toBe('5');
    expect(evaluate('10 - 4 * 2').toString()).toBe('2');
    expect(evaluate('(10 - 4) * 2').toString()).toBe('12');
    expect(evaluate('7 / 2').toString()).toBe('3.5');
  });

  it('avoids binary-float error (0.1 + 0.2 === 0.3)', () => {
    expect(evaluate('0.1 + 0.2').toString()).toBe('0.3');
  });

  it('handles percent as desk-calculator semantics', () => {
    expect(evaluate('200 + 10%').toString()).toBe('220');
    expect(evaluate('200 * 10%').toString()).toBe('20');
    expect(evaluate('50%').toString()).toBe('0.5');
  });

  it('handles unary minus and unicode operators', () => {
    expect(evaluate('-5 + 8').toString()).toBe('3');
    expect(evaluate('6 × 7').toString()).toBe('42');
    expect(evaluate('84 ÷ 2').toString()).toBe('42');
  });

  it('converts directly to minor units', () => {
    expect(evaluateToMinor('12.50 + 7.50', 'USD')).toBe(2000);
    expect(evaluateToMinor('1000 / 3', 'JPY')).toBe(333); // half-even round
  });

  it('reports errors without throwing via tryEvaluate', () => {
    expect(tryEvaluate('').ok).toBe(false);
    expect(tryEvaluate('1 / 0').ok).toBe(false);
    expect(tryEvaluate('(1 + 2').ok).toBe(false);
    expect(tryEvaluate('-5').ok).toBe(false); // negative amount rejected
    expect(tryEvaluate('2 + 2').value?.toString()).toBe('4');
  });

  it('never invokes eval (rejects arbitrary identifiers)', () => {
    expect(tryEvaluate('alert(1)').ok).toBe(false);
    expect(tryEvaluate('a + b').ok).toBe(false);
  });
});

describe('calculator with a comma decimal mark', () => {
  it('reads "12,50" as twelve and a half', () => {
    expect(evaluateToMinor('12,50', 'MAD')).toBe(1250);
    expect(evaluateToMinor('12,5 + 0,5', 'EUR')).toBe(1300);
  });
  it('keeps commas as thousands separators', () => {
    expect(evaluateToMinor('1,000', 'USD')).toBe(100000);
    expect(evaluateToMinor('1,234.56 + 1', 'USD')).toBe(123556);
  });
});
