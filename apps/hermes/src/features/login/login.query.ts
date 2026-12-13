'use client';

import { useMutation, useQueryClient } from '@studio/hephaestus/query';

import { USER_QUERY_KEY } from '@/queries/user';

import { login } from './login.services';

export const useLoginMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: login,
    onSuccess: () => queryClient.removeQueries({ queryKey: USER_QUERY_KEY }),
  });
};
