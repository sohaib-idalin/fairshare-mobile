// eslint-disable-next-line import/no-named-as-default -- big.js has one export, named Big
import Big from 'big.js';
import { currencyExponent } from './currency';
import { normalizeNumber, roundMinorHalfEven } from './money';

/**
 * A safe arithmetic evaluator for amount fields. Supports + - * / % ( ) and
 * decimals. NEVER uses eval and NEVER uses JS floats — all math is big.js on
 * decimal strings. Returns a result in *major* units as a Big; callers convert
 * to minor units for the target currency.
 *
 * `%` is treated as "percent of the running value" like a desk calculator:
 *   "200 + 10%"  → 200 + (200 * 10/100) = 220
 *   "50%"        → 0.5
 *   "200 * 10%"  → 20
 */
type Tok =
  | { t: 'num'; v: Big }
  | { t: 'op'; v: '+' | '-' | '*' | '/' }
  | { t: 'pct' }
  | { t: 'lp' }
  | { t: 'rp' };

export interface CalcResult {
  ok: boolean;
  value?: Big;
  error?: string;
}

Big.DP = 40; // internal precision for division; final result is rounded on commit
Big.RM = 2; // half-even

function tokenize(input: string): Tok[] {
  const tokens: Tok[] = [];
  let i = 0;
  const s = input.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  let prevType: Tok['t'] | 'start' = 'start';
  while (i < s.length) {
    const c = s[i]!;
    if (c === ' ') {
      i++;
      continue;
    }
    if (/[0-9.,]/.test(c)) {
      let raw = '';
      while (i < s.length && /[0-9.,]/.test(s[i]!)) raw += s[i++];
      // "12,50" is twelve and a half on a French keyboard; "1,000" is a thousand.
      const num = normalizeNumber(raw);
      if (num === '' || (num.match(/\./g) || []).length > 1) throw new Error('Malformed number');
      tokens.push({ t: 'num', v: new Big(num === '.' ? '0' : num) });
      prevType = 'num';
      continue;
    }
    if (c === '+' || c === '-') {
      // unary minus/plus: at start, after an operator, or after '('
      if (prevType === 'start' || prevType === 'op' || prevType === 'lp') {
        if (c === '-') {
          tokens.push({ t: 'num', v: new Big(0) });
          tokens.push({ t: 'op', v: '-' });
        }
        // unary plus is a no-op
      } else {
        tokens.push({ t: 'op', v: c });
      }
      prevType = 'op';
      i++;
      continue;
    }
    if (c === '*' || c === '/') {
      tokens.push({ t: 'op', v: c });
      prevType = 'op';
      i++;
      continue;
    }
    if (c === '%') {
      tokens.push({ t: 'pct' });
      prevType = 'pct';
      i++;
      continue;
    }
    if (c === '(') {
      tokens.push({ t: 'lp' });
      prevType = 'lp';
      i++;
      continue;
    }
    if (c === ')') {
      tokens.push({ t: 'rp' });
      prevType = 'rp';
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${c}"`);
  }
  return tokens;
}

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };

function apply(op: string, a: Big, b: Big): Big {
  switch (op) {
    case '+':
      return a.plus(b);
    case '-':
      return a.minus(b);
    case '*':
      return a.times(b);
    case '/':
      if (b.eq(0)) throw new Error('Division by zero');
      return a.div(b);
    default:
      throw new Error(`Unknown operator ${op}`);
  }
}

/** Evaluate an expression string to a Big (major units). Throws on invalid input. */
export function evaluate(input: string): Big {
  const tokens = tokenize(input.trim());
  if (tokens.length === 0) return new Big(0);

  // Shunting-yard with an inline % post-operator that reads the operand stack.
  const output: Big[] = [];
  const ops: string[] = [];

  const reduce = () => {
    const op = ops.pop()!;
    const b = output.pop();
    const a = output.pop();
    if (a === undefined || b === undefined) throw new Error('Malformed expression');
    output.push(apply(op, a, b));
  };

  for (const tok of tokens) {
    if (tok.t === 'num') {
      output.push(tok.v);
    } else if (tok.t === 'pct') {
      const top = output.pop();
      if (top === undefined) throw new Error('Malformed expression');
      // percent-of-running-value semantics
      const pending = ops[ops.length - 1];
      if ((pending === '+' || pending === '-') && output.length >= 1) {
        const base = output[output.length - 1]!;
        output.push(base.times(top).div(100));
      } else if ((pending === '*' || pending === '/') && output.length >= 1) {
        output.push(top.div(100));
      } else {
        output.push(top.div(100));
      }
    } else if (tok.t === 'op') {
      while (
        ops.length > 0 &&
        ops[ops.length - 1] !== '(' &&
        PREC[ops[ops.length - 1]!]! >= PREC[tok.v]!
      ) {
        reduce();
      }
      ops.push(tok.v);
    } else if (tok.t === 'lp') {
      ops.push('(');
    } else if (tok.t === 'rp') {
      while (ops.length > 0 && ops[ops.length - 1] !== '(') reduce();
      if (ops.pop() !== '(') throw new Error('Mismatched parentheses');
    }
  }
  while (ops.length > 0) {
    if (ops[ops.length - 1] === '(') throw new Error('Mismatched parentheses');
    reduce();
  }
  if (output.length !== 1) throw new Error('Malformed expression');
  return output[0]!;
}

/** Safe wrapper returning a result object instead of throwing. */
export function tryEvaluate(input: string): CalcResult {
  const trimmed = input.trim();
  if (trimmed === '') return { ok: false, error: 'empty' };
  try {
    const value = evaluate(trimmed);
    if (!value.gte(0)) return { ok: false, error: 'negative' };
    return { ok: true, value };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'invalid' };
  }
}

/** Evaluate an expression directly to minor units for a currency (half-even). */
export function evaluateToMinor(input: string, currency: string): number {
  const value = evaluate(input);
  const exp = currencyExponent(currency);
  const scaled = value.times(new Big(10).pow(exp));
  return roundMinorHalfEven(scaled);
}
