'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@studio/iris/components/card';
import { useRouter } from 'next/navigation';

import { ROUTES } from '@/constants/routes';

import { SetPasswordForm } from './set-password.components';
import { SET_PASSWORD_TEXT } from './set-password.constants';
import { useSetPasswordMutation } from './set-password.query';

export const SetPassword = ({ email }: { email: string }) => {
  const router = useRouter();
  const { mutate, isPending } = useSetPasswordMutation();

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{SET_PASSWORD_TEXT.title}</CardTitle>
        <CardDescription>{SET_PASSWORD_TEXT.description}</CardDescription>
        <p className="text-sm">
          {SET_PASSWORD_TEXT.signedInAs} <span className="font-medium">{email}</span>
        </p>
      </CardHeader>
      <CardContent>
        <SetPasswordForm
          isPending={isPending}
          onSubmit={(values) =>
            mutate(values, { onSuccess: () => router.replace(ROUTES.dashboard) })
          }
        />
      </CardContent>
    </Card>
  );
};
