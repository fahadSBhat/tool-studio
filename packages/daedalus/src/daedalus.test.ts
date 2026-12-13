import { describe, expect, it } from 'vitest';

import {
  TEMPLATES,
  defaultValues,
  evaluateSpec,
  formatValue,
  matchTemplate,
  outputsOf,
  verifySpec,
} from './index.ts';
import { evaluate, parseFormula } from './formula.ts';

const calc = (expr: string, vars: Record<string, number> = {}): number =>
  evaluate(parseFormula(expr), vars);

describe('formula', () => {
  it.each([
    ['1 + 2 * 3', 7],
    ['(1 + 2) * 3', 9],
    ['-2 * -3', 6],
    ['10 - 2 - 3', 5],
    ['2 * 3 % 4', 2],
    ['1 < 2', 1],
    ['2 <= 1', 0],
    ['1 == 1 && 2 != 3', 1],
    ['0 || 0', 0],
    ['!0', 1],
    ['!5', 0],
    ['min(3, 1, 2)', 1],
    ['max(3, 9)', 9],
    ['round(2.567, 2)', 2.57],
    ['round(2.5)', 3],
    ['floor(2.9) + ceil(2.1)', 5],
    ['abs(-4)', 4],
    ['pow(2, 10)', 1024],
    ['sqrt(81)', 9],
    ['iif(1 > 2, 10, 20)', 20],
    ['1e3 + .5', 1000.5],
  ])('evaluates %s', (expr, expected) => {
    expect(calc(expr)).toBeCloseTo(expected, 10);
  });

  it('uses variables and keeps unknown ones NaN', () => {
    expect(calc('a * b', { a: 3, b: 4 })).toBe(12);
    expect(calc('zzz + 1')).toBeNaN();
  });

  it('turns division by zero and bad math into NaN', () => {
    expect(calc('1 / 0')).toBeNaN();
    expect(calc('5 % 0')).toBeNaN();
    expect(calc('log(0)')).toBeNaN();
    expect(calc('sqrt(-1)')).toBeNaN();
  });

  it('does not evaluate the untaken iif branch', () => {
    expect(calc('iif(1, 5, 1 / 0)')).toBe(5);
  });

  it.each([
    'a; b',
    'a.b',
    'a[0]',
    '`x`',
    '"s"',
    "'s'",
    'a = 1',
    '{}',
    'a ? b : c',
    '1 +',
    '(1',
    '1 2',
    ')',
  ])('rejects %s', (expr) => {
    expect(() => parseFormula(expr)).toThrow();
  });

  it('rejects overlong and deeply nested input', () => {
    expect(() => parseFormula('1+'.repeat(300) + '1')).toThrow(/longer/);
    expect(() => parseFormula('('.repeat(200) + '1' + ')'.repeat(200))).toThrow();
  });

  it('does not expose prototype names as variables', () => {
    expect(calc('constructor', {})).toBeNaN();
    expect(calc('__proto__', {})).toBeNaN();
  });
});

describe('verifier', () => {
  const base = TEMPLATES[0]!.spec;
  const clone = () => structuredClone(base);

  it.each(TEMPLATES.map((t) => [t.id, t.spec] as const))('template %s passes', (_id, spec) => {
    const r = verifySpec(spec);
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
  });

  const codeOf = (mutate: (s: ReturnType<typeof clone>) => void): string[] => {
    const s = clone();
    mutate(s);
    return verifySpec(s).issues.map((i) => i.code);
  };

  it('flags each error code', () => {
    expect(verifySpec({ v: 2 }).issues[0]?.code).toBe('E_SCHEMA');
    expect(codeOf((s) => s.fields.push({ ...s.fields[0]! }))).toContain('E_DUP_KEY');
    expect(codeOf((s) => (s.fields[0]!.key = 'constructor'))).toContain('E_RESERVED_KEY');
    expect(codeOf((s) => (s.compute[0]!.expr = 'nope * 2'))).toContain('E_UNKNOWN_VAR');
    expect(codeOf((s) => (s.compute[0]!.expr = 'emi + 1'))).toContain('E_FORWARD_REF');
    expect(codeOf((s) => (s.compute[0]!.expr = 'rate; 1'))).toContain('E_FORBIDDEN_TOKEN');
    expect(codeOf((s) => (s.compute[0]!.expr = 'fetch(1)'))).toContain('E_UNKNOWN_FUNCTION');
    expect(codeOf((s) => (s.compute[0]!.expr = 'sqrt(1, 2)'))).toContain('E_ARITY');
    expect(codeOf((s) => (s.compute[0]!.expr = 'rate +'))).toContain('E_SYNTAX');
    expect(codeOf((s) => (s.compute[0]!.expr = '1+'.repeat(300) + '1'))).toContain('E_SCHEMA');
    expect(codeOf((s) => ((s.fields[0] as { min: number }).min = 9e9))).toContain('E_RANGE');
    expect(codeOf((s) => (s.display[0]!.key = 'ghost'))).toContain('E_MISSING_DISPLAY_KEY');
    expect(codeOf((s) => (s.display[0]!.currency = 'usd'))).toContain('E_CURRENCY');
    expect(codeOf((s) => (s.store.extra[0]!.key = 'amount'))).toContain('E_STORE_FIELD');
    expect(
      codeOf((s) => {
        s.store.save = [];
        s.store.extra = [];
      }),
    ).toContain('E_STORE_MODE');
  });

  it('catches division by zero hidden in the allowed range', () => {
    const s = clone();
    s.compute[1]!.expr = 'amount * r / (1 - pow(1 + r, -months))';
    const r = verifySpec(s);
    expect(r.ok).toBe(false);
    expect(r.issues.map((i) => i.code)).toContain('E_NON_FINITE');
  });
});

describe('engine', () => {
  it('computes the loan template', () => {
    const spec = verifySpec(TEMPLATES[0]!.spec).spec!;
    const out = outputsOf(
      spec,
      evaluateSpec(spec, { ...defaultValues(spec), amount: 100000, rate: 12, months: 12 }),
    );
    expect(out.emi).toBeCloseTo(8884.88, 1);
  });

  it('handles zero interest and clamps out-of-range input', () => {
    const spec = verifySpec(TEMPLATES[0]!.spec).spec!;
    const zero = evaluateSpec(spec, { ...defaultValues(spec), amount: 1200, rate: 0, months: 12 });
    expect(zero.emi).toBe(100);
    const clamped = evaluateSpec(spec, { ...defaultValues(spec), months: -5, amount: Number.NaN });
    expect(Number.isFinite(clamped.emi)).toBe(true);
  });

  it('never yields a non-finite displayed value across random inputs for every template', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const t of TEMPLATES) {
      const spec = verifySpec(t.spec).spec!;
      for (let i = 0; i < 200; i++) {
        const values = defaultValues(spec);
        for (const f of spec.fields) {
          if (
            (f.type === 'number' || f.type === 'range') &&
            f.min !== undefined &&
            f.max !== undefined
          ) {
            values[f.key] = f.min + rnd() * (f.max - f.min);
          }
        }
        const out = outputsOf(spec, evaluateSpec(spec, values));
        for (const v of Object.values(out)) expect(v).not.toBeNull();
      }
    }
  });

  it('formats values and hides non-finite ones', () => {
    expect(formatValue(1234.5, { as: 'currency', currency: 'USD' })).toBe('$1,234.50');
    expect(formatValue(12.345, { as: 'percent', decimals: 1 })).toBe('12.3%');
    expect(formatValue(Number.NaN, { as: 'number' })).toBe('-');
    expect(formatValue(null, { as: 'number' })).toBe('-');
  });
});

describe('templates', () => {
  it('matches by keyword', () => {
    expect(matchTemplate('loan emi calculator')?.id).toBe('loan-emi');
    expect(matchTemplate('Split the BILL with tip')?.id).toBe('tip-split');
    expect(matchTemplate('compound growth of my sip')?.id).toBe('investment-growth');
    expect(matchTemplate('make me a poem generator')).toBeNull();
  });
});
