import { z } from 'zod';

export const requestCodeSchema = z.object({ email: z.email('Enter a valid email') });
export type RequestCodeValues = z.infer<typeof requestCodeSchema>;

export const verifyCodeSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6 digit code'),
});
export type VerifyCodeValues = z.infer<typeof verifyCodeSchema>;
