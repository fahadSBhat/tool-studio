'use client';

import { useQuery } from '@studio/hephaestus/query';

import type { User } from '@/schemas/user';
import { getMe } from '@/services/user';

export const USER_QUERY_KEY = ['user', 'me'] as const;

const USER_REFETCH_INTERVAL_MS = 5 * 60 * 1000;

export const useUserQuery = ({ initialData }: { initialData?: User } = {}) =>
  useQuery({
    queryKey: USER_QUERY_KEY,
    queryFn: () => getMe(),
    initialData,
    refetchInterval: USER_REFETCH_INTERVAL_MS,
    refetchOnWindowFocus: true,
  });
