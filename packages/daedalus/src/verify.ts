import { evaluateSpec, defaultValues } from './engine.ts';
import { FormulaError, checkCalls, collectVars, parseFormula } from './formula.ts';
import { toolSpecSchema, type Field, type ToolSpec, type Values } from './spec.ts';

export interface Issue {
  code: string;
  path: string;
  message: string;
}

export interface VerifyResult {
  ok: boolean;
  issues: Issue[];
  spec: ToolSpec | null;
}

const RESERVED = new Set([
  'true',
  'false',
  'null',
  'undefined',
  'constructor',
  'prototype',
  '__proto__',
]);

function allKeys(spec: ToolSpec): string[] {
  return [...spec.fields.map((f) => f.key), ...spec.compute.map((c) => c.key)];
}

function boundsOf(f: Field): number[] {
  if (f.type === 'select') return f.options.map((o) => o.value);
  if (f.type === 'toggle') return [0, 1];
  if (f.type === 'text') return [];
  const out = [f.default];
  if (f.min !== undefined) out.push(f.min);
  if (f.max !== undefined) out.push(f.max);
  return out;
}

export function verifySpec(raw: unknown): VerifyResult {
  const parsed = toolSpecSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      spec: null,
      issues: parsed.error.issues.map((i) => ({
        code: 'E_SCHEMA',
        path: i.path.join('.'),
        message: i.message,
      })),
    };
  }
  const spec = parsed.data;
  const issues: Issue[] = [];

  // Keys: unique and not reserved.
  const seen = new Set<string>();
  for (const [i, k] of allKeys(spec).entries()) {
    if (seen.has(k))
      issues.push({ code: 'E_DUP_KEY', path: `key[${i}]`, message: `Key "${k}" is used twice` });
    if (RESERVED.has(k))
      issues.push({ code: 'E_RESERVED_KEY', path: `key[${i}]`, message: `"${k}" is reserved` });
    seen.add(k);
  }

  // Field ranges and defaults.
  spec.fields.forEach((f, i) => {
    if (f.type === 'number' || f.type === 'range') {
      if (f.min !== undefined && f.max !== undefined && f.min > f.max) {
        issues.push({
          code: 'E_RANGE',
          path: `fields.${i}`,
          message: `${f.key}: min is greater than max`,
        });
      }
      if (
        (f.min !== undefined && f.default < f.min) ||
        (f.max !== undefined && f.default > f.max)
      ) {
        issues.push({
          code: 'E_RANGE',
          path: `fields.${i}.default`,
          message: `${f.key}: default is outside min and max`,
        });
      }
    }
    if (f.type === 'select' && !f.options.some((o) => o.value === f.default)) {
      issues.push({
        code: 'E_RANGE',
        path: `fields.${i}.default`,
        message: `${f.key}: default is not one of the options`,
      });
    }
  });

  // Formulas: syntax, whitelist, references in order.
  const numericFields = new Set(spec.fields.filter((f) => f.type !== 'text').map((f) => f.key));
  const known = new Set(numericFields);
  const computeKeys = new Set(spec.compute.map((c) => c.key));
  spec.compute.forEach((c, i) => {
    try {
      const ast = parseFormula(c.expr);
      const callIssue = checkCalls(ast);
      if (callIssue)
        issues.push({
          code: callIssue.code,
          path: `compute.${i}.expr`,
          message: callIssue.message,
        });
      for (const v of collectVars(ast)) {
        if (known.has(v)) continue;
        if (computeKeys.has(v)) {
          issues.push({
            code: 'E_FORWARD_REF',
            path: `compute.${i}.expr`,
            message: `"${v}" is used before it is computed`,
          });
        } else {
          issues.push({
            code: 'E_UNKNOWN_VAR',
            path: `compute.${i}.expr`,
            message: `Unknown name "${v}"`,
          });
        }
      }
    } catch (e) {
      const code = e instanceof FormulaError ? e.code : 'E_SYNTAX';
      issues.push({
        code,
        path: `compute.${i}.expr`,
        message: e instanceof Error ? e.message : 'Invalid formula',
      });
    }
    known.add(c.key);
  });

  // Display keys exist.
  spec.display.forEach((d, i) => {
    if (!known.has(d.key)) {
      issues.push({
        code: 'E_MISSING_DISPLAY_KEY',
        path: `display.${i}.key`,
        message: `"${d.key}" is not a field or computed value`,
      });
    }
    if (d.as === 'currency' && d.currency !== undefined && !/^[A-Z]{3}$/.test(d.currency)) {
      issues.push({
        code: 'E_CURRENCY',
        path: `display.${i}.currency`,
        message: 'Currency must be a 3-letter uppercase code',
      });
    }
  });

  // Store block.
  if (spec.store.mode !== 'off') {
    const extraKeys = new Set<string>();
    spec.store.extra.forEach((f, i) => {
      if (seen.has(f.key) || extraKeys.has(f.key)) {
        issues.push({
          code: 'E_STORE_FIELD',
          path: `store.extra.${i}`,
          message: `Store field "${f.key}" clashes with another key`,
        });
      }
      extraKeys.add(f.key);
    });
    if (spec.store.save.length === 0 && spec.store.extra.length === 0) {
      issues.push({
        code: 'E_STORE_MODE',
        path: 'store',
        message: 'Store saves nothing: choose inputs, outputs or extra fields',
      });
    }
  }

  // Numeric stress test, only when the structure is sound.
  if (issues.length === 0) {
    const bad = stressTest(spec);
    issues.push(...bad);
  }

  return { ok: issues.length === 0, issues, spec: issues.length === 0 ? spec : null };
}

function stressTest(spec: ToolSpec): Issue[] {
  const base = defaultValues(spec);
  const scenarios: Values[] = [base];
  for (const f of spec.fields) {
    for (const b of boundsOf(f)) {
      scenarios.push({ ...base, [f.key]: f.type === 'toggle' ? b === 1 : b });
    }
  }
  const lo: Values = { ...base };
  const hi: Values = { ...base };
  for (const f of spec.fields) {
    if (f.type === 'number' || f.type === 'range') {
      if (f.min !== undefined) lo[f.key] = f.min;
      if (f.max !== undefined) hi[f.key] = f.max;
    }
  }
  scenarios.push(lo, hi);

  const issues: Issue[] = [];
  const reported = new Set<string>();
  for (const sc of scenarios) {
    const scope = evaluateSpec(spec, sc);
    const keysToCheck = new Set([
      ...spec.compute.map((c) => c.key),
      ...spec.display.map((d) => d.key),
    ]);
    for (const k of keysToCheck) {
      const v = scope[k];
      if ((v === undefined || !Number.isFinite(v)) && !reported.has(k)) {
        reported.add(k);
        const idx = spec.compute.findIndex((c) => c.key === k);
        issues.push({
          code: 'E_NON_FINITE',
          path: idx >= 0 ? `compute.${idx}.expr` : `display.${k}`,
          message: `"${k}" is not a finite number for some allowed inputs (division by zero, log of a non-positive number or overflow); guard it with iif()`,
        });
      }
    }
  }
  return issues;
}

export function capabilityManifest(): Record<string, unknown> {
  return {
    layouts: ['form-result'],
    fieldTypes: ['number', 'range', 'select', 'toggle', 'text'],
    functions: ['min', 'max', 'round', 'floor', 'ceil', 'abs', 'pow', 'sqrt', 'log', 'exp', 'iif'],
    operators: ['+', '-', '*', '/', '%', '<', '<=', '>', '>=', '==', '!=', '&&', '||', '!'],
    saving: [
      'Each time the person presses Save (or automatically), the current inputs, the calculated results and a few extra note fields are saved as one record with their name.',
      'The tool shows that person’s saved records as a list, so logs and trackers (workouts, expenses, readings, measurements) ARE possible: one entry per Save.',
      'A saved record is a single row of fields: no nested items, no editing of old entries, no sharing between people.',
    ],
    cannot: [
      'strings or text calculations in formulas',
      'dates or times as values',
      'charts or graphs',
      'a list of items inside one record (a to-do list with many items, an invoice with many lines)',
      'network access, files, PDFs or documents',
      'web pages, games or custom layouts',
    ],
  };
}
