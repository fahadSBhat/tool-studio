import { z } from 'zod';

import { http } from '@/services/http';

import { API_ENDPOINTS } from './reset-password.constants';

export const previewPasswordReset = (token: string) =>
  http.post({
    url: API_ENDPOINTS.PREVIEW,
    data: { token },
    responseSchema: z.object({ valid: z.boolean() }),
  });

export const resetPassword = ({ token, password }: { token: string; password: string }) =>
  http.post({
    url: API_ENDPOINTS.RESET,
    data: { token, password },
    responseSchema: z.object({ message: z.string() }),
  });
