import { z } from 'zod';

import {
  compareResponseSchema,
  planOutcomeSchema,
  runtimeSchema,
  toolRecordListSchema,
  toolRecordSchema,
  toolWithVersionSchema,
} from '@/schemas/tool';
import { http } from '@/services/http';
import type { Answer, Engine, Plan, Tier } from '@/types/studio';

import { API_ENDPOINTS } from './studio.constants';

export const planTool = (
  prompt: string,
  answers: Answer[],
  toolId: string | null,
  engine: Engine,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/plan`,
    data: { prompt, answers, engine, ...(toolId ? { toolId } : {}) },
    responseSchema: planOutcomeSchema,
  });

export const createTool = (
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
  tier: Tier,
  engine: Engine,
) =>
  http.post({
    url: API_ENDPOINTS.TOOLS,
    data: { prompt, answers, plan, tier, engine },
    responseSchema: toolWithVersionSchema,
  });

export const refineTool = (
  toolId: string,
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
  tier: Tier,
  engine: Engine,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/refine`,
    data: { prompt, answers, plan, tier, engine },
    responseSchema: toolWithVersionSchema,
  });

/** Builds a new tool with both engines from the same plan; each result is saved as a version. */
export const compareTool = (
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
  tier: Tier,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/compare`,
    data: { prompt, answers, plan, tier },
    responseSchema: compareResponseSchema,
  });

/** The same for a change: both engines start from the tool's latest version. */
export const compareRefine = (
  toolId: string,
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
  tier: Tier,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/compare`,
    data: { prompt, answers, plan, tier },
    responseSchema: compareResponseSchema,
  });

export const restoreVersion = (toolId: string, number: number) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/versions/${number}/restore`,
    responseSchema: toolWithVersionSchema,
  });

export type SaveRecordInput = {
  inputs: Record<string, number | boolean | string>;
  extra: Record<string, number | boolean | string>;
};

export const saveRecord = (toolId: string, body: SaveRecordInput) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/records`,
    data: body,
    responseSchema: toolRecordSchema,
  });

/** Custom code tools save one flat record; the server checks it against the tool's manifest. */
export const saveCodeRecord = (toolId: string, data: Record<string, unknown>) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/records`,
    data: { data },
    responseSchema: toolRecordSchema,
  });

/** React, bundled once on the server, that every sandboxed tool page loads. */
export const getRuntime = () =>
  http.get({ url: `${API_ENDPOINTS.TOOLS}/runtime`, responseSchema: runtimeSchema });

export const listRecords = (toolId: string) =>
  http.get({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/records`,
    params: { limit: 50 },
    responseSchema: toolRecordListSchema,
  });

export const deleteRecord = (toolId: string, recordId: string) =>
  http.delete({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/records/${recordId}`,
    responseSchema: z.undefined(),
  });
