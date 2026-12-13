import { z } from 'zod';

import { http } from '@/services/http';

import { API_ENDPOINTS } from './logout.constants';

export const logout = () =>
  http.post({ url: API_ENDPOINTS.LOGOUT, responseSchema: z.object({ message: z.string() }) });
