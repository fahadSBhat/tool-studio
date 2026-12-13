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
