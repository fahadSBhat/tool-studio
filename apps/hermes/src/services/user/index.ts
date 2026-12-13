import type { ServerContext } from '@studio/hephaestus/http';

import { authResponseSchema } from '@/schemas/user';
import { http } from '@/services/http';

import { API_ENDPOINTS } from './user.constants';

export const getMe = (serverContext?: ServerContext) =>
  http.get({ url: API_ENDPOINTS.ME, responseSchema: authResponseSchema, serverContext });
