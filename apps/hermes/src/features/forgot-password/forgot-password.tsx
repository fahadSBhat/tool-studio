'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@studio/iris/components/card';
import Link from 'next/link';

import { ROUTES } from '@/constants/routes';

import { ForgotPasswordForm } from './forgot-password.components';
import { FORGOT_PASSWORD_TEXT } from './forgot-password.constants';
import { useForgotPasswordMutation } from './forgot-password.query';

export const ForgotPassword = () => {
  const { mutate, isPending, isSuccess } = useForgotPasswordMutation();

  if (isSuccess) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{FORGOT_PASSWORD_TEXT.doneTitle}</CardTitle>
          <CardDescription>{FORGOT_PASSWORD_TEXT.doneDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href={ROUTES.login} className="text-sm underline">
            Back to sign in
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{FORGOT_PASSWORD_TEXT.title}</CardTitle>
        <CardDescription>{FORGOT_PASSWORD_TEXT.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ForgotPasswordForm isPending={isPending} onSubmit={(values) => mutate(values)} />
        <p className="text-muted-foreground text-sm">
          Remembered it?{' '}
          <Link href={ROUTES.login} className="text-foreground underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
};
