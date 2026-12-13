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

import { SET_PASSWORD_TEXT } from './set-password.constants';
import { setPasswordSchema, type SetPasswordValues } from './set-password.schema';

export const SetPasswordForm = ({
  onSubmit,
  isPending,
}: {
  onSubmit: (values: SetPasswordValues) => void;
  isPending: boolean;
}) => {
  const form = useForm<SetPasswordValues>({
    resolver: zodResolver(setPasswordSchema),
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
              <FormLabel>Password</FormLabel>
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
          {SET_PASSWORD_TEXT.submit}
        </Button>
      </form>
    </Form>
  );
};
