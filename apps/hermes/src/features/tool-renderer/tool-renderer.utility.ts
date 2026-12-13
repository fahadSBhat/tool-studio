import { formatValue, type Field, type ToolSpec } from '@studio/daedalus';

import { RENDERER_TEXT } from './tool-renderer.constants';

export interface DetailRow {
  label: string;
  value: string;
}

export interface DetailGroup {
  title: string;
  rows: DetailRow[];
}

type Saved = Record<string, unknown> | undefined;

/** One saved input shown the way the form showed it: a select's label, Yes/No for a switch, a unit. */
export const describeValue = (field: Field, value: unknown): string => {
  if (value === undefined || value === null || value === '') return RENDERER_TEXT.noValue;
  if (field.type === 'toggle') return value ? RENDERER_TEXT.yes : RENDERER_TEXT.no;
  if (field.type === 'select') {
    return field.options.find((option) => option.value === value)?.label ?? String(value);
  }
  const text = String(value);
  return 'unit' in field && field.unit ? `${text} ${field.unit}` : text;
};

/** Everything a saved record holds, grouped for reading: results, the inputs used, and any notes. */
export const recordDetails = (spec: ToolSpec, data: Record<string, unknown>): DetailGroup[] => {
  const outputs = (data.outputs ?? undefined) as Saved;
  const inputs = (data.inputs ?? undefined) as Saved;
  const extra = (data.extra ?? undefined) as Saved;
  const groups: DetailGroup[] = [];

  if (outputs) {
    groups.push({
      title: RENDERER_TEXT.results,
      rows: spec.display.map((entry) => ({
        label: entry.label,
        value: formatValue((outputs[entry.key] ?? null) as number | null, entry),
      })),
    });
  }
  if (inputs) {
    groups.push({
      title: RENDERER_TEXT.inputs,
      rows: spec.fields.map((field) => ({
        label: field.label,
        value: describeValue(field, inputs[field.key]),
      })),
    });
  }
  if (extra && spec.store.extra.length > 0) {
    groups.push({
      title: RENDERER_TEXT.notes,
      rows: spec.store.extra.map((field) => ({
        label: field.label,
        value: describeValue(field, extra[field.key]),
      })),
    });
  }
  return groups;
};
