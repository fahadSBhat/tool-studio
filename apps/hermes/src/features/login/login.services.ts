import { authResponseSchema } from '@/schemas/user';
import { http } from '@/services/http';

import { API_ENDPOINTS } from './login.constants';
import type { LoginValues } from './login.schema';

export const login = (data: LoginValues) =>
  http.post({ url: API_ENDPOINTS.LOGIN, data, responseSchema: authResponseSchema });
