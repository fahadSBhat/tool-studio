import { EXAMPLE_SPECS } from '@studio/daedalus';
import { describe, expect, it } from 'vitest';

import { toolWithVersionSchema } from '@/schemas/tool';

import { errorText, formatMetrics, planFromSpec, versionFromApi } from '../studio.utility';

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

  it('carries the build metrics onto the version, and has none for a restore', () => {
    const metrics = {
      engine: 'adk',
      durationMs: 1500,
      llmCalls: 1,
      inputTokens: 10,
      outputTokens: 5,
      repairs: 0,
    };
    const built = toolWithVersionSchema.parse({ ...apiResult(null), metrics });

    expect(versionFromApi(built).metrics).toEqual(metrics);
    expect(versionFromApi(apiResult(1)).metrics).toBeUndefined();
  });

  it('keeps metrics the server sends and drops fields it does not know', () => {
    const parsed = toolWithVersionSchema.parse({
      ...apiResult(null),
      metrics: {
        engine: 'langgraph',
        durationMs: 1,
        llmCalls: 1,
        inputTokens: 0,
        outputTokens: 0,
        repairs: 0,
        trace: ['build', 'verify: ok'],
      },
    });

    expect(parsed.metrics).not.toHaveProperty('trace');
    expect(() =>
      toolWithVersionSchema.parse({ ...apiResult(null), metrics: { engine: 'crew' } }),
    ).toThrow();
  });

  describe('formatMetrics', () => {
    const base = {
      engine: 'adk' as const,
      durationMs: 12_340,
      llmCalls: 3,
      inputTokens: 3000,
      outputTokens: 1100,
      repairs: 1,
    };

    it('shows engine, time, calls, tokens and repairs on one line', () => {
      expect(formatMetrics(base)).toBe(
        'Google ADK · 12.3s · 3 model calls · 4.1k tokens · 1 repair',
      );
    });

    it('leaves out tokens it does not know and repairs that did not happen', () => {
      expect(
        formatMetrics({
          ...base,
          engine: 'langgraph',
          llmCalls: 1,
          inputTokens: 0,
          outputTokens: 0,
          repairs: 0,
        }),
      ).toBe('LangGraph · 12.3s · 1 model call');
    });

    it('pluralises repairs', () => {
      expect(formatMetrics({ ...base, repairs: 2 })).toContain('2 repairs');
    });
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
