import { z } from 'zod';

import { http } from '@/services/http';

import { API_ENDPOINTS } from './signup.constants';
import type { SignupValues } from './signup.schema';

export const signup = (data: SignupValues) =>
  http.post({
    url: API_ENDPOINTS.SIGNUP,
    data,
    responseSchema: z.object({ message: z.string() }),
  });
