import { z } from 'zod';
import { MAX_PROMPT_LENGTH } from './tool.constants';

export const createToolSchema = z.strictObject({
  prompt: z.string().trim().min(3).max(MAX_PROMPT_LENGTH),
});
export type CreateToolDto = z.output<typeof createToolSchema>;

export const refineToolSchema = createToolSchema;
export type RefineToolDto = CreateToolDto;

export const renameToolSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
});
export type RenameToolDto = z.output<typeof renameToolSchema>;

export const versionParamsSchema = z.strictObject({
  id: z.uuid(),
  number: z.coerce.number().int().min(1),
});
export type VersionParams = z.output<typeof versionParamsSchema>;

export const recordParamsSchema = z.strictObject({ id: z.uuid(), recordId: z.uuid() });
export type RecordParams = z.output<typeof recordParamsSchema>;

export const createRecordSchema = z.strictObject({
  inputs: z.record(z.string(), z.union([z.number(), z.boolean(), z.string()])).optional(),
  extra: z.record(z.string(), z.union([z.number(), z.boolean(), z.string()])).optional(),
});
export type CreateRecordDto = z.output<typeof createRecordSchema>;

export const listRecordsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export type ListRecordsQuery = z.output<typeof listRecordsQuerySchema>;
