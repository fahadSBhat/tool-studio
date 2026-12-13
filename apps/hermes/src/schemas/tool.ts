import { codeManifestSchema, toolSpecSchema } from '@studio/daedalus';
import { z } from 'zod';

export const toolSchema = z.object({
  id: z.string(),
  title: z.string(),
  latestVersion: z.number(),
  storeMode: z.string(),
});

const versionBase = {
  number: z.number(),
  prompt: z.string(),
  changeSummary: z.string().nullable(),
  restoredFrom: z.number().nullable(),
  createdAt: z.string(),
};

/** A version is either a spec the app draws or a compiled custom component run in the sandbox. */
export const toolVersionSchema = z.discriminatedUnion('kind', [
  z.object({ ...versionBase, kind: z.literal('SPEC'), spec: toolSpecSchema }),
  z.object({
    ...versionBase,
    kind: z.literal('CODE'),
    source: z.string(),
    compiled: z.string(),
    manifest: codeManifestSchema,
  }),
]);
/** What one agent run cost. Both engines report it in this shape. */
export const runMetricsSchema = z.object({
  engine: z.enum(['langgraph', 'adk']),
  durationMs: z.number(),
  llmCalls: z.number(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  repairs: z.number(),
});

/**
 * Create, refine and restore all answer with the tool and the version they just made. Create and
 * refine also report what the build cost; a restore runs no agent, so it has no metrics.
 */
export const toolWithVersionSchema = z.object({
  tool: toolSchema,
  version: toolVersionSchema,
  metrics: runMetricsSchema.optional(),
});

/** One engine's part of a comparison: the version it saved, or why it could not build. */
export const comparisonResultSchema = z.object({
  engine: z.enum(['langgraph', 'adk']),
  version: toolVersionSchema.nullish(),
  metrics: runMetricsSchema.nullish(),
  error: z.string().optional(),
});

/** Comparing builds the same request with both engines and saves each result as a version. */
export const compareResponseSchema = z.object({
  tool: toolSchema,
  results: z.array(comparisonResultSchema),
});

export type CompareResponse = z.output<typeof compareResponseSchema>;

export const toolRecordSchema = z.object({
  id: z.string(),
  authorName: z.string(),
  versionNumber: z.number(),
  data: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});

export const toolRecordListSchema = z.object({ items: z.array(toolRecordSchema) });

export const runtimeSchema = z.object({ js: z.string(), hash: z.string() });

export type ToolWithVersion = z.output<typeof toolWithVersionSchema>;
export type ToolRecord = z.output<typeof toolRecordSchema>;

export const questionSchema = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()),
});

export const planSchema = z.object({
  title: z.string(),
  summary: z.string(),
  features: z.array(z.string()),
  fields: z.array(z.string()),
  layout: z.string(),
  sketch: z.string().default(''),
  diagram: z.string().default(''),
  assumptions: z.array(z.string()),
  outOfScope: z.array(z.string()),
});

/** The planner either needs answers, cannot build the request, or returns the plan to approve. */
export const planOutcomeSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('questions'), questions: z.array(questionSchema) }),
  z.object({
    status: z.literal('plan'),
    tier: z.enum(['SPEC', 'CODE']),
    plan: planSchema,
    metrics: runMetricsSchema.optional(),
  }),
  z.object({ status: z.literal('unsupported'), message: z.string() }),
  z.object({ status: z.literal('reply'), message: z.string() }),
]);

export type PlanOutcome = z.output<typeof planOutcomeSchema>;
