import { z } from 'zod';

import { authResponseSchema } from '@/schemas/user';
import { http } from '@/services/http';

import { API_ENDPOINTS } from './verify-email.constants';

export const verifyEmail = (token: string) =>
  http.post({
    url: API_ENDPOINTS.VERIFY_EMAIL,
    data: { token },
    responseSchema: authResponseSchema,
  });

export const previewVerifyEmail = (token: string) =>
  http.post({
    url: API_ENDPOINTS.PREVIEW,
    data: { token },
    responseSchema: z.object({ email: z.string() }),
  });
