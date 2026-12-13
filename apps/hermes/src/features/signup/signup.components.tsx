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

import { SIGNUP_TEXT } from './signup.constants';
import { signupSchema, type SignupValues } from './signup.schema';

export const SignupForm = ({
  onSubmit,
  isPending,
}: {
  onSubmit: (values: SignupValues) => void;
  isPending: boolean;
}) => {
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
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
          {SIGNUP_TEXT.submit}
        </Button>
      </form>
    </Form>
  );
};
