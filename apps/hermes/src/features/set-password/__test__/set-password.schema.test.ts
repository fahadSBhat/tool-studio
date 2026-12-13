import { describe, expect, it } from 'vitest';

import { setPasswordSchema } from '../set-password.schema';

describe('setPasswordSchema', () => {
  it('accepts a long enough password that matches its confirmation', () => {
    const result = setPasswordSchema.safeParse({
      password: 'Long-enough-password',
      confirmPassword: 'Long-enough-password',
    });

    expect(result.success).toBe(true);
  });

  it('rejects a short password', () => {
    const result = setPasswordSchema.safeParse({ password: 'short', confirmPassword: 'short' });

    expect(result.success).toBe(false);
  });

  it('rejects a password without a capital letter', () => {
    const result = setPasswordSchema.safeParse({
      password: 'long-enough-password',
      confirmPassword: 'long-enough-password',
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Include at least one capital letter');
  });

  it('accepts a capital letter anywhere in the password', () => {
    const result = setPasswordSchema.safeParse({
      password: 'long-enough-passworD',
      confirmPassword: 'long-enough-passworD',
    });

    expect(result.success).toBe(true);
  });

  it('rejects a confirmation that does not match', () => {
    const result = setPasswordSchema.safeParse({
      password: 'Long-enough-password',
      confirmPassword: 'Something-else-entirely',
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['confirmPassword']);
  });
});
