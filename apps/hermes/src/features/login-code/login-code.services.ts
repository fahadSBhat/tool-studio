import { z } from 'zod';

import { authResponseSchema } from '@/schemas/user';
import { http } from '@/services/http';

import { API_ENDPOINTS } from './login-code.constants';

export const requestCode = (data: { email: string }) =>
  http.post({
    url: API_ENDPOINTS.REQUEST,
    data,
    responseSchema: z.object({ message: z.string() }),
  });

export const verifyCode = (data: { email: string; otp: string }) =>
  http.post({ url: API_ENDPOINTS.VERIFY, data, responseSchema: authResponseSchema });
