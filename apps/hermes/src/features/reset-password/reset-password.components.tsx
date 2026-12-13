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
import { PasswordInput } from '@studio/iris/components/password-input';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { RESET_PASSWORD_TEXT } from './reset-password.constants';
import { resetPasswordSchema, type ResetPasswordValues } from './reset-password.schema';

export const ResetPasswordForm = ({
  onSubmit,
  isPending,
}: {
  onSubmit: (values: ResetPasswordValues) => void;
  isPending: boolean;
}) => {
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>New password</FormLabel>
              <FormControl>
                <PasswordInput
                  autoComplete="new-password"
                  {...field}
                  onChange={(event) => {
                    field.onChange(event);
                    if (form.formState.isSubmitted) void form.trigger('confirmPassword');
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={isPending}>
          {RESET_PASSWORD_TEXT.submit}
        </Button>
      </form>
    </Form>
  );
};
