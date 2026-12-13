import { EXAMPLE_SPECS } from '@studio/daedalus';
import { describe, expect, it } from 'vitest';
import { describeValue, recordDetails } from '../tool-renderer.utility';

const spec = EXAMPLE_SPECS[0]!.spec;

describe('recordDetails', () => {
  it('lists results, inputs and notes with the labels the form used', () => {
    const outputs = Object.fromEntries(spec.display.map((entry) => [entry.key, 12]));
    const inputs = Object.fromEntries(spec.fields.map((field) => [field.key, 5]));

    const groups = recordDetails(spec, { outputs, inputs });

    expect(groups.map((group) => group.title)).toEqual(['Results', 'Inputs']);
    expect(groups[0]!.rows.map((row) => row.label)).toEqual(
      spec.display.map((entry) => entry.label),
    );
    expect(groups[1]!.rows).toHaveLength(spec.fields.length);
  });

  it('shows only what was saved', () => {
    expect(recordDetails(spec, {})).toEqual([]);
    expect(recordDetails(spec, { outputs: {} }).map((group) => group.title)).toEqual(['Results']);
  });

  it('marks an input that was not saved', () => {
    const [first] = spec.fields;
    expect(describeValue(first!, undefined)).toBe('Not set');
  });
});

describe('describeValue', () => {
  it('shows a switch as Yes or No', () => {
    const toggle = { type: 'toggle', key: 'k', label: 'L', default: false } as never;
    expect(describeValue(toggle, true)).toBe('Yes');
    expect(describeValue(toggle, false)).toBe('No');
  });

  it('shows a select by its label and a number with its unit', () => {
    const select = {
      type: 'select',
      key: 'k',
      label: 'L',
      default: 1,
      options: [{ value: 1, label: 'Monthly' }],
    } as never;
    const number = { type: 'number', key: 'k', label: 'L', unit: 'kg', default: 0 } as never;

    expect(describeValue(select, 1)).toBe('Monthly');
    expect(describeValue(number, 70)).toBe('70 kg');
  });
});
