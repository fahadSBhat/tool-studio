'use client';

import { Button } from '@studio/iris/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@studio/iris/components/card';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ROUTES } from '@/constants/routes';

import { ResetPasswordForm } from './reset-password.components';
import { RESET_PASSWORD_TEXT } from './reset-password.constants';
import { useResetPasswordMutation, useResetPasswordPreviewQuery } from './reset-password.query';

export const ResetPassword = ({ token }: { token?: string }) => {
  const [savedToken] = useState(token);
  const preview = useResetPasswordPreviewQuery(savedToken);
  const { mutate, isPending, isSuccess, isError } = useResetPasswordMutation();

  useEffect(() => {
    if (token) window.history.replaceState(null, '', ROUTES.resetPassword);
  }, [token]);

  if (isSuccess) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{RESET_PASSWORD_TEXT.success.title}</CardTitle>
          <CardDescription>{RESET_PASSWORD_TEXT.success.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href={ROUTES.login}>Sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!savedToken || preview.isError || isError) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{RESET_PASSWORD_TEXT.invalid.title}</CardTitle>
          <CardDescription>{RESET_PASSWORD_TEXT.invalid.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href={ROUTES.forgotPassword}>Request a new link</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (preview.isPending) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{RESET_PASSWORD_TEXT.checking.title}</CardTitle>
          <CardDescription>{RESET_PASSWORD_TEXT.checking.description}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{RESET_PASSWORD_TEXT.title}</CardTitle>
        <CardDescription>{RESET_PASSWORD_TEXT.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ResetPasswordForm
          isPending={isPending}
          onSubmit={({ password }) => mutate({ token: savedToken, password })}
        />
      </CardContent>
    </Card>
  );
};
