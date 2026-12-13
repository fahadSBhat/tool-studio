'use client';

import { useMutation, useQueryClient } from '@studio/hephaestus/query';
import { useRouter } from 'next/navigation';

import { ROUTES } from '@/constants/routes';
import { useGlobalStore } from '@/store/global';

import { logout } from './logout.services';

export const useLogoutMutation = () => {
  const queryClient = useQueryClient();
  const router = useRouter();
  const setUser = useGlobalStore((store) => store.setUser);

  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      setUser(undefined);
      queryClient.clear();
      router.replace(ROUTES.login);
      router.refresh();
    },
  });
};
