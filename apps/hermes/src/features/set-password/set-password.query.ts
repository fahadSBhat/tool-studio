'use client';

import { useMutation, useQueryClient } from '@studio/hephaestus/query';

import { USER_QUERY_KEY } from '@/queries/user';

import { setPassword } from './set-password.services';

export const useSetPasswordMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setPassword,
    onSuccess: () => queryClient.removeQueries({ queryKey: USER_QUERY_KEY }),
  });
};
