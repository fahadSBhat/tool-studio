'use client';

import { Button } from '@studio/iris/components/button';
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
import { useForm } from 'react-hook-form';

import { FORGOT_PASSWORD_TEXT } from './forgot-password.constants';
import { forgotPasswordSchema, type ForgotPasswordValues } from './forgot-password.schema';

export const ForgotPasswordForm = ({
  onSubmit,
  isPending,
}: {
  onSubmit: (values: ForgotPasswordValues) => void;
  isPending: boolean;
}) => {
  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField
          control={form.control}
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
        <Button type="submit" className="w-full" disabled={isPending}>
          {FORGOT_PASSWORD_TEXT.submit}
        </Button>
      </form>
    </Form>
  );
};
