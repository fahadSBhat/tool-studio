import { USER_KINDS, USER_ROLES } from '@studio/themis';
import { z } from 'zod';

export const userSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  role: z.enum([USER_ROLES.admin, USER_ROLES.user]),
  kind: z.enum([USER_KINDS.guest, USER_KINDS.member]),
  status: z.string(),
  displayName: z.string().nullable().optional(),
  locale: z.string().default('en'),
  timezone: z.string().default('UTC'),
  groups: z.array(z.string()).default([]),
  hasPassword: z.boolean().default(false),
});

export type User = z.infer<typeof userSchema>;

export const authResponseSchema = z.object({ user: userSchema }).transform(({ user }) => user);
