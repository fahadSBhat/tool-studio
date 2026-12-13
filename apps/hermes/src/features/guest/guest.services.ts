import { authResponseSchema } from '@/schemas/user';
import { http } from '@/services/http';

import { API_ENDPOINTS } from './guest.constants';

export const startGuest = () =>
  http.post({ url: API_ENDPOINTS.GUEST, data: {}, responseSchema: authResponseSchema });
