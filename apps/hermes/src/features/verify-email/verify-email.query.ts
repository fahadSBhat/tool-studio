'use client';

import { useMutation, useQuery, useQueryClient } from '@studio/hephaestus/query';

import { USER_QUERY_KEY } from '@/queries/user';

import { previewVerifyEmail, verifyEmail } from './verify-email.services';

export const useVerifyEmailMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: verifyEmail,
    onSuccess: () => queryClient.removeQueries({ queryKey: USER_QUERY_KEY }),
  });
};

export const useVerifyEmailPreviewQuery = (token?: string) =>
  useQuery({
    queryKey: ['verify-email', 'preview', token],
    queryFn: () => previewVerifyEmail(token ?? ''),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
  });
