'use client';

import { useMutation, useQueryClient } from '@studio/hephaestus/query';

import { USER_QUERY_KEY } from '@/queries/user';

import { requestCode, verifyCode } from './login-code.services';

export const useRequestCodeMutation = () => useMutation({ mutationFn: requestCode });

export const useVerifyCodeMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: verifyCode,
    onSuccess: () => queryClient.removeQueries({ queryKey: USER_QUERY_KEY }),
  });
};
