import { evaluate, parseFormula, type Node } from './formula.ts';
import type { Display, Field, ToolSpec, Values } from './spec.ts';

export function defaultValues(spec: ToolSpec): Values {
  const out: Values = {};
  for (const f of spec.fields) out[f.key] = f.default;
  return out;
}

export function clampValue(field: Field, raw: unknown): number | boolean | string {
  switch (field.type) {
    case 'toggle':
      return raw === true || raw === 1;
    case 'text':
      return typeof raw === 'string' ? raw.slice(0, field.maxLength ?? 200) : field.default;
    case 'select': {
      const n = Number(raw);
      return field.options.some((o) => o.value === n) ? n : field.default;
    }
    default: {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) return field.default;
      let v = n;
      if (field.min !== undefined) v = Math.max(field.min, v);
      if (field.max !== undefined) v = Math.min(field.max, v);
      return v;
    }
  }
}

export function numericInputs(spec: ToolSpec, values: Values): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of spec.fields) {
    if (f.type === 'text') continue;
    const v = clampValue(f, values[f.key]);
    out[f.key] = typeof v === 'boolean' ? (v ? 1 : 0) : Number(v);
  }
  return out;
}

const astCache = new Map<string, Node>();
export function parseCached(expr: string): Node {
  let n = astCache.get(expr);
  if (!n) {
    n = parseFormula(expr);
    if (astCache.size > 2000) astCache.clear();
    astCache.set(expr, n);
  }
  return n;
}

/** Runs every compute step in order. Non-finite results stay NaN so callers can hide them. */
export function evaluateSpec(spec: ToolSpec, values: Values): Record<string, number> {
  const scope = numericInputs(spec, values);
  for (const c of spec.compute) {
    let result: number;
    try {
      result = evaluate(parseCached(c.expr), scope);
    } catch {
      result = Number.NaN;
    }
    scope[c.key] = Number.isFinite(result) ? result : Number.NaN;
  }
  return scope;
}

export function outputsOf(
  spec: ToolSpec,
  scope: Record<string, number>,
): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const d of spec.display) {
    const v = scope[d.key];
    out[d.key] = v !== undefined && Number.isFinite(v) ? v : null;
  }
  return out;
}

export function formatValue(
  value: number | null | undefined,
  d: Pick<Display, 'as' | 'currency' | 'decimals'>,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  try {
    switch (d.as) {
      case 'currency':
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: d.currency ?? 'USD',
          maximumFractionDigits: d.decimals ?? 2,
        }).format(value);
      case 'percent':
        return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: d.decimals ?? 2 }).format(value)}%`;
      case 'integer':
        return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
      default:
        return new Intl.NumberFormat('en-US', { maximumFractionDigits: d.decimals ?? 2 }).format(
          value,
        );
    }
  } catch {
    return String(value);
  }
}
