import { toolSpecSchema } from '@studio/daedalus';
import { z } from 'zod';

export const toolSchema = z.object({
  id: z.string(),
  title: z.string(),
  latestVersion: z.number(),
  storeMode: z.string(),
});

export const toolVersionSchema = z.object({
  number: z.number(),
  prompt: z.string(),
  spec: toolSpecSchema,
  changeSummary: z.string().nullable(),
  restoredFrom: z.number().nullable(),
  createdAt: z.string(),
});

/** Create, refine and restore all answer with the tool and the version they just made. */
export const toolWithVersionSchema = z.object({
  tool: toolSchema,
  version: toolVersionSchema,
});

export const toolRecordSchema = z.object({
  id: z.string(),
  authorName: z.string(),
  versionNumber: z.number(),
  data: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});

export const toolRecordListSchema = z.object({ items: z.array(toolRecordSchema) });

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
  assumptions: z.array(z.string()),
  outOfScope: z.array(z.string()),
});

/** The planner either needs answers, cannot build the request, or returns the plan to approve. */
export const planOutcomeSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('questions'), questions: z.array(questionSchema) }),
  z.object({ status: z.literal('plan'), plan: planSchema }),
  z.object({ status: z.literal('unsupported'), message: z.string() }),
]);

export type PlanOutcome = z.output<typeof planOutcomeSchema>;
