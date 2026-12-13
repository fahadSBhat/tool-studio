import { z } from 'zod';

import { http } from '@/services/http';

import { API_ENDPOINTS } from './forgot-password.constants';
import type { ForgotPasswordValues } from './forgot-password.schema';

export const requestPasswordReset = ({ email }: ForgotPasswordValues) =>
  http.post({
    url: API_ENDPOINTS.FORGOT_PASSWORD,
    data: { email },
    responseSchema: z.object({ message: z.string() }),
  });
