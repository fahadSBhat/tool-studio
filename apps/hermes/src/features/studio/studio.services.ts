import { z } from 'zod';

import {
  planOutcomeSchema,
  toolRecordListSchema,
  toolRecordSchema,
  toolWithVersionSchema,
} from '@/schemas/tool';
import { http } from '@/services/http';
import type { Answer, Plan } from '@/types/studio';

import { API_ENDPOINTS } from './studio.constants';

export const planTool = (prompt: string, answers: Answer[], toolId: string | null) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/plan`,
    data: { prompt, answers, ...(toolId ? { toolId } : {}) },
    responseSchema: planOutcomeSchema,
  });

export const createTool = (prompt: string, answers: Answer[], plan: Plan | undefined) =>
  http.post({
    url: API_ENDPOINTS.TOOLS,
    data: { prompt, answers, plan },
    responseSchema: toolWithVersionSchema,
  });

export const refineTool = (
  toolId: string,
  prompt: string,
  answers: Answer[],
  plan: Plan | undefined,
) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/refine`,
    data: { prompt, answers, plan },
    responseSchema: toolWithVersionSchema,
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
