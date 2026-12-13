import { z } from 'zod';

import { toolRecordListSchema, toolRecordSchema, toolWithVersionSchema } from '@/schemas/tool';
import { http } from '@/services/http';

import { API_ENDPOINTS } from './studio.constants';

export const createTool = (prompt: string) =>
  http.post({ url: API_ENDPOINTS.TOOLS, data: { prompt }, responseSchema: toolWithVersionSchema });

export const refineTool = (toolId: string, prompt: string) =>
  http.post({
    url: `${API_ENDPOINTS.TOOLS}/${toolId}/refine`,
    data: { prompt },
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
