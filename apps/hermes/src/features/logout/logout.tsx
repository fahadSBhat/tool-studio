'use client';

import { Button } from '@studio/iris/components/button';

import { useLogoutMutation } from './logout.query';

export const LogoutButton = () => {
  const { mutate, isPending } = useLogoutMutation();

  return (
    <Button variant="ghost" size="sm" onClick={() => mutate()} disabled={isPending}>
      Sign out
    </Button>
  );
};
