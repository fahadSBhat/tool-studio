import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(255).pipe(z.email());
const newPassword = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128)
  .regex(/\p{Lu}/u, 'Include at least one capital letter');
const token = z.string().min(20).max(200);
const signupToken = z.string().min(20).max(1024);

export const signupSchema = z.strictObject({ email });
export type SignupDto = z.output<typeof signupSchema>;

export const setPasswordSchema = z.strictObject({ password: newPassword });
export type SetPasswordDto = z.output<typeof setPasswordSchema>;

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1).max(128),
});
export type LoginDto = z.output<typeof loginSchema>;

export const verifyEmailSchema = z.strictObject({ token: signupToken });
export type VerifyEmailDto = z.output<typeof verifyEmailSchema>;

export const emailOnlySchema = z.strictObject({ email });
export type EmailOnlyDto = z.output<typeof emailOnlySchema>;

export const resetPasswordPreviewSchema = z.strictObject({ token });
export type ResetPasswordPreviewDto = z.output<typeof resetPasswordPreviewSchema>;

export const verifyOtpSchema = z.strictObject({
  email,
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6 digit code'),
});
export type VerifyOtpDto = z.output<typeof verifyOtpSchema>;

export const resetPasswordSchema = z.strictObject({ token, password: newPassword });
export type ResetPasswordDto = z.output<typeof resetPasswordSchema>;
