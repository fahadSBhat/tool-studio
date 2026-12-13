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
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { ROUTES } from '@/constants/routes';

import { VERIFY_EMAIL_TEXT } from './verify-email.constants';
import { useVerifyEmailMutation, useVerifyEmailPreviewQuery } from './verify-email.query';

export const VerifyEmail = ({ token }: { token?: string }) => {
  const router = useRouter();
  const preview = useVerifyEmailPreviewQuery(token);
  const { mutate, isPending, isSuccess, isError } = useVerifyEmailMutation();

  useEffect(() => {
    if (token) window.history.replaceState(null, '', ROUTES.verifyEmail);
  }, [token]);

  const confirm = () => {
    if (token) mutate(token, { onSuccess: () => router.replace(ROUTES.setPassword) });
  };

  const failed = !token || isError || preview.isError;
  const checking = !failed && !isSuccess && preview.isPending;
  const text = isSuccess
    ? VERIFY_EMAIL_TEXT.success
    : failed
      ? VERIFY_EMAIL_TEXT.invalid
      : checking
        ? VERIFY_EMAIL_TEXT.checking
        : VERIFY_EMAIL_TEXT.confirm;

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.description}</CardDescription>
        {!failed && !isSuccess && preview.data ? (
          <p className="text-sm font-medium break-all">{preview.data.email}</p>
        ) : null}
      </CardHeader>
      <CardContent className="flex gap-2">
        {failed ? (
          <>
            <Button asChild>
              <Link href={ROUTES.signup}>Sign up again</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={ROUTES.login}>Sign in</Link>
            </Button>
          </>
        ) : isSuccess || checking ? null : (
          <Button onClick={confirm} disabled={isPending}>
            {VERIFY_EMAIL_TEXT.continue}
          </Button>
        )}
      </CardContent>
    </Card>
  );
};
