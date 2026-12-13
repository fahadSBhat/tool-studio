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

import { ROUTES } from '@/constants/routes';
import { GuestButton } from '@/features/guest';

import { LoginForm } from './login.components';
import { LOGIN_TEXT } from './login.constants';
import { useLoginMutation } from './login.query';

export const Login = () => {
  const router = useRouter();
  const { mutate, isPending } = useLoginMutation();

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{LOGIN_TEXT.title}</CardTitle>
        <CardDescription>{LOGIN_TEXT.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <LoginForm
          isPending={isPending}
          onSubmit={(values) => mutate(values, { onSuccess: () => router.push(ROUTES.dashboard) })}
        />
        <div className="flex items-center justify-between text-sm">
          <Link href={ROUTES.forgotPassword} className="text-foreground underline">
            Forgot password?
          </Link>
          <Link href={ROUTES.loginCode} className="text-foreground underline">
            Email me a code
          </Link>
        </div>
        <div className="space-y-2 border-t pt-4">
          <Button asChild variant="outline" className="w-full">
            <Link href={ROUTES.signup}>Create an account</Link>
          </Button>
          <GuestButton variant="ghost" className="w-full" />
        </div>
      </CardContent>
    </Card>
  );
};
