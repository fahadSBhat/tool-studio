import { describe, expect, it } from 'vitest';
import {
  loginSchema,
  resetPasswordSchema,
  setPasswordSchema,
  signupSchema,
  verifyOtpSchema,
} from '../auth.dto';

const token = 'a'.repeat(30);

describe('password rules', () => {
  it.each([
    ['set password', (password: string) => setPasswordSchema.safeParse({ password })],
    ['reset password', (password: string) => resetPasswordSchema.safeParse({ token, password })],
  ])('%s accepts a long password with a capital letter', (_name, parse) => {
    expect(parse('Long-enough-password').success).toBe(true);
  });

  it.each([
    ['set password', (password: string) => setPasswordSchema.safeParse({ password })],
    ['reset password', (password: string) => resetPasswordSchema.safeParse({ token, password })],
  ])('%s rejects a password without a capital letter', (_name, parse) => {
    const result = parse('long-enough-password');

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toContain(
      'Include at least one capital letter',
    );
  });

  it('rejects a short password even with a capital letter', () => {
    expect(setPasswordSchema.safeParse({ password: 'Short1' }).success).toBe(false);
  });

  it('rejects a password over 128 characters', () => {
    expect(setPasswordSchema.safeParse({ password: `A${'a'.repeat(128)}` }).success).toBe(false);
  });
});

describe('request bodies are strict', () => {
  it('signup lowercases and trims the email', () => {
    expect(signupSchema.parse({ email: '  Alice@Example.COM ' })).toEqual({
      email: 'alice@example.com',
    });
  });

  it('signup rejects unknown keys such as a role', () => {
    expect(signupSchema.safeParse({ email: 'a@example.com', role: 'ADMIN' }).success).toBe(false);
  });

  it('login rejects unknown keys', () => {
    expect(
      loginSchema.safeParse({ email: 'a@example.com', password: 'x', kind: 'MEMBER' }).success,
    ).toBe(false);
  });

  it('otp must be exactly six digits', () => {
    expect(verifyOtpSchema.safeParse({ email: 'a@example.com', otp: '123456' }).success).toBe(true);
    expect(verifyOtpSchema.safeParse({ email: 'a@example.com', otp: '12345' }).success).toBe(false);
    expect(verifyOtpSchema.safeParse({ email: 'a@example.com', otp: '12345a' }).success).toBe(
      false,
    );
  });
});
