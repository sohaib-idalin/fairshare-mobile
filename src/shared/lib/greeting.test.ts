import { describe, expect, it } from 'vitest';
import { greeting, todayLabel } from './greeting';

const at = (h: number) => new Date(2026, 11, 11, h, 30);

describe('greeting', () => {
  it('follows the time of day', () => {
    expect(greeting('Sam', at(7))).toBe('Good morning, Sam');
    expect(greeting('Sam', at(13))).toBe('Good afternoon, Sam');
    expect(greeting('Sam', at(20))).toBe('Good evening, Sam');
    expect(greeting('Sam', at(2))).toBe('Good evening, Sam');
  });

  it('drops the comma when there is no name', () => {
    expect(greeting('', at(9))).toBe('Good morning');
    expect(greeting('   ', at(9))).toBe('Good morning');
  });
});

describe('todayLabel', () => {
  it('names the weekday, day and month', () => {
    expect(todayLabel(at(9), 'en-GB')).toBe('Friday 11 December');
  });
});
