'use client';

import { useMutation, useQuery } from '@studio/hephaestus/query';

import { previewPasswordReset, resetPassword } from './reset-password.services';

export const useResetPasswordPreviewQuery = (token?: string) =>
  useQuery({
    queryKey: ['reset-password-preview', token],
    queryFn: () => previewPasswordReset(token as string),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
  });

export const useResetPasswordMutation = () => useMutation({ mutationFn: resetPassword });
