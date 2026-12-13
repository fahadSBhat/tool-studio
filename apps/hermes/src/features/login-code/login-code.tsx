'use client';

import { Button } from '@studio/iris/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@studio/iris/components/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@studio/iris/components/form';
import { Input } from '@studio/iris/components/input';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { ROUTES } from '@/constants/routes';

import { LOGIN_CODE_TEXT } from './login-code.constants';
import { useRequestCodeMutation, useVerifyCodeMutation } from './login-code.query';
import {
  requestCodeSchema,
  verifyCodeSchema,
  type RequestCodeValues,
  type VerifyCodeValues,
} from './login-code.schema';

export const LoginCode = () => {
  const router = useRouter();
  const [email, setEmail] = useState<string>();
  const request = useRequestCodeMutation();
  const verify = useVerifyCodeMutation();
  const requestForm = useForm<RequestCodeValues>({
    resolver: zodResolver(requestCodeSchema),
    defaultValues: { email: '' },
  });
  const verifyForm = useForm<VerifyCodeValues>({
    resolver: zodResolver(verifyCodeSchema),
    defaultValues: { otp: '' },
  });

  const sendCode = (values: RequestCodeValues) =>
    request.mutate(values, { onSuccess: () => setEmail(values.email) });

  const confirmCode = (values: VerifyCodeValues) =>
    email &&
    verify.mutate({ email, otp: values.otp }, { onSuccess: () => router.push(ROUTES.dashboard) });

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{LOGIN_CODE_TEXT.title}</CardTitle>
        <CardDescription>
          {email ? LOGIN_CODE_TEXT.verifyDescription : LOGIN_CODE_TEXT.requestDescription}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {email ? (
          <Form {...verifyForm}>
            <form onSubmit={verifyForm.handleSubmit(confirmCode)} className="space-y-4" noValidate>
              <p className="text-sm font-medium break-all">{email}</p>
              <FormField
                control={verifyForm.control}
                name="otp"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Code</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" autoComplete="one-time-code" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={verify.isPending}>
                {LOGIN_CODE_TEXT.verifySubmit}
              </Button>
            </form>
          </Form>
        ) : (
          <Form {...requestForm}>
            <form onSubmit={requestForm.handleSubmit(sendCode)} className="space-y-4" noValidate>
              <FormField
                control={requestForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={request.isPending}>
                {LOGIN_CODE_TEXT.requestSubmit}
              </Button>
            </form>
          </Form>
        )}
        <Link href={ROUTES.login} className="text-sm underline">
          Use a password instead
        </Link>
      </CardContent>
    </Card>
  );
};
