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
import type { Answer, Engine, Plan, StyleName, Tier } from '@/types/studio';

import { API_ENDPOINTS } from './studio.constants';

/** The remembered style, sent only when there is one so the planner can skip the question. */
const withStyle = (style: StyleName | null) => (style ? { style } : {});

export const planTool = (
  prompt: string,
  answers: Answer[],
  toolId: string | null,
  engine: Engine,
  style: StyleName | null,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/plan`,
    data: { prompt, answers, engine, ...withStyle(style), ...(toolId ? { toolId } : {}) },
    responseSchema: planOutcomeSchema,
  });

export const createTool = (
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
  tier: Tier,
  engine: Engine,
  style: StyleName | null,
) =>
  http.post({
    url: API_ENDPOINTS.TOOLS,
    data: { prompt, answers, plan, tier, engine, ...withStyle(style) },
    responseSchema: toolWithVersionSchema,
  });

export const refineTool = (
  toolId: string,
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
  tier: Tier,
  engine: Engine,
  style: StyleName | null,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/refine`,
    data: { prompt, answers, plan, tier, engine, ...withStyle(style) },
    responseSchema: toolWithVersionSchema,
  });

/** Builds a new tool with both engines from the same plan; each result is saved as a version. */
export const compareTool = (
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
  tier: Tier,
  style: StyleName | null,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/compare`,
    data: { prompt, answers, plan, tier, ...withStyle(style) },
    responseSchema: compareResponseSchema,
  });

/** The same for a change: both engines start from the tool's latest version. */
export const compareRefine = (
  toolId: string,
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
  tier: Tier,
  style: StyleName | null,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/compare`,
    data: { prompt, answers, plan, tier, ...withStyle(style) },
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
