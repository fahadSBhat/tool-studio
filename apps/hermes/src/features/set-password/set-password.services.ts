import { z } from 'zod';

import { http } from '@/services/http';

import { API_ENDPOINTS } from './set-password.constants';
import type { SetPasswordValues } from './set-password.schema';

export const setPassword = ({ password }: SetPasswordValues) =>
  http.post({
    url: API_ENDPOINTS.SET_PASSWORD,
    data: { password },
    responseSchema: z.object({ message: z.string() }),
  });
