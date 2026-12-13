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

import { SignupForm } from './signup.components';
import { SIGNUP_TEXT } from './signup.constants';
import { useSignupMutation } from './signup.query';

export const Signup = () => {
  const { mutate, isPending, isSuccess } = useSignupMutation();

  if (isSuccess) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{SIGNUP_TEXT.doneTitle}</CardTitle>
          <CardDescription>{SIGNUP_TEXT.doneDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href={ROUTES.login} className="text-sm underline">
            Go to sign in
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{SIGNUP_TEXT.title}</CardTitle>
        <CardDescription>{SIGNUP_TEXT.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <SignupForm isPending={isPending} onSubmit={(values) => mutate(values)} />
        <p className="text-muted-foreground text-sm">
          Already have an account?{' '}
          <Link href={ROUTES.login} className="text-foreground underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
};
