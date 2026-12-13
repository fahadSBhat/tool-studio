'use client';

import { Button } from '@studio/iris/components/button';
import type { ComponentProps } from 'react';
import { useRouter } from 'next/navigation';

import { ROUTES } from '@/constants/routes';

import { useGuestMutation } from './guest.query';

export const GuestButton = ({
  variant = 'default',
  className,
}: Pick<ComponentProps<typeof Button>, 'variant' | 'className'>) => {
  const router = useRouter();
  const { mutate, isPending } = useGuestMutation();

  return (
    <Button
      type="button"
      variant={variant}
      className={className}
      disabled={isPending}
      onClick={() => mutate(undefined, { onSuccess: () => router.push(ROUTES.dashboard) })}
    >
      Continue as guest
    </Button>
  );
};
