import { z } from 'zod';
import { AGENT_ENGINES, DEFAULT_ENGINE } from '../agent/agent.contract';
import { answersSchema, planSchema, tierSchema } from '../agent/agent.schemas';
import { STYLE_NAMES } from '../agent/agent.styles';
import { MAX_PROMPT_LENGTH } from './tool.constants';

const prompt = z.string().trim().min(1).max(MAX_PROMPT_LENGTH);

/** Which framework runs the agent. LangGraph unless the caller asks for Google ADK. */
const engine = z.enum(AGENT_ENGINES).default(DEFAULT_ENGINE);

/** The visual style the user set once. The studio remembers it and sends it, so the planner stops asking. */
const style = z.enum(STYLE_NAMES).optional();

/** Asks the planner for questions or a plan. 	oolId makes it a change to an existing tool. */
export const planToolSchema = z.strictObject({
  prompt,
  answers: answersSchema,
  toolId: z.uuid().optional(),
  engine,
  style,
});
export type PlanToolDto = z.output<typeof planToolSchema>;

/** Builds (create) or changes (refine) a tool from the prompt, the answers and the approved plan. */
export const buildToolSchema = z.strictObject({
  prompt,
  answers: answersSchema,
  plan: planSchema.optional(),
  /** SPEC for a form-and-result tool, CODE for a custom React component. Comes from the planner. */
  tier: tierSchema.default('SPEC'),
  engine,
  style,
});
export type BuildToolDto = z.output<typeof buildToolSchema>;

/** The same request as a build, without an engine: a comparison builds it with every engine. */
export const compareToolSchema = buildToolSchema.omit({ engine: true });
export type CompareToolDto = z.output<typeof compareToolSchema>;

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

const scalar = z.union([z.number(), z.boolean(), z.string()]);

/** Form-and-result tools send inputs and extra; code tools send data, checked against their manifest. */
export const createRecordSchema = z.strictObject({
  inputs: z.record(z.string(), scalar).optional(),
  extra: z.record(z.string(), scalar).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});
export type CreateRecordDto = z.output<typeof createRecordSchema>;

export const listRecordsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export type ListRecordsQuery = z.output<typeof listRecordsQuerySchema>;
