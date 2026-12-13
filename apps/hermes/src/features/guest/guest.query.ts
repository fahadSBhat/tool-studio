'use client';

import { useMutation, useQueryClient } from '@studio/hephaestus/query';

import { USER_QUERY_KEY } from '@/queries/user';

import { startGuest } from './guest.services';

export const useGuestMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: startGuest,
    onSuccess: () => queryClient.removeQueries({ queryKey: USER_QUERY_KEY }),
  });
};
