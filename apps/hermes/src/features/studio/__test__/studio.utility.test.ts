import { EXAMPLE_SPECS } from '@studio/daedalus';
import { describe, expect, it } from 'vitest';

import { toolWithVersionSchema } from '@/schemas/tool';

import { errorText, planFromSpec, versionFromApi } from '../studio.utility';

const spec = EXAMPLE_SPECS[0]!.spec;

const apiResult = (restoredFrom: number | null) =>
  toolWithVersionSchema.parse({
    tool: { id: 't1', title: spec.title, latestVersion: 2, storeMode: 'manual' },
    version: {
      kind: 'SPEC',
      number: 2,
      prompt: 'loan emi calculator',
      spec,
      changeSummary: null,
      restoredFrom,
      createdAt: '2026-12-13T10:00:00.000Z',
    },
  });

describe('studio utility', () => {
  it('summarises a spec as a plan', () => {
    const plan = planFromSpec(spec);

    expect(plan.title).toBe(spec.title);
    expect(plan.fields).toEqual(spec.fields.map((field) => field.label));
    expect(plan.features).toEqual(spec.display.map((entry) => entry.label));
  });

  it('keeps the prompt of a normal version', () => {
    expect(versionFromApi(apiResult(null))).toMatchObject({
      number: 2,
      prompt: 'loan emi calculator',
    });
  });

  it('labels a restored version so the chat shows a restore chip', () => {
    expect(versionFromApi(apiResult(1)).prompt).toBe('Restored v1');
  });

  it('rejects an API spec that fails the shared schema', () => {
    const bad = {
      tool: { id: 't', title: 'x', latestVersion: 1, storeMode: 'off' },
      version: {
        kind: 'SPEC',
        number: 1,
        prompt: 'p',
        spec: { ...spec, layout: 'table' },
        changeSummary: null,
        restoredFrom: null,
        createdAt: 'now',
      },
    };

    expect(toolWithVersionSchema.safeParse(bad).success).toBe(false);
  });

  it('turns unknown errors into a safe message', () => {
    expect(errorText(new Error('Boom'))).toBe('Boom');
    expect(errorText('nope')).toBe('Something went wrong. Try again.');
  });
});
