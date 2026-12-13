import { describe, expect, it } from 'vitest';

import { resetPasswordSchema } from '../reset-password.schema';

const valid = { password: 'Str0ng-passw0rd', confirmPassword: 'Str0ng-passw0rd' };

describe('resetPasswordSchema', () => {
  it('accepts a strong matching password', () => {
    expect(resetPasswordSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects a short password', () => {
    expect(
      resetPasswordSchema.safeParse({ password: 'Short1', confirmPassword: 'Short1' }).success,
    ).toBe(false);
  });

  it('rejects a password without a capital letter', () => {
    const password = 'all-lowercase-password';
    expect(resetPasswordSchema.safeParse({ password, confirmPassword: password }).success).toBe(
      false,
    );
  });

  it('rejects a mismatch', () => {
    expect(
      resetPasswordSchema.safeParse({ ...valid, confirmPassword: 'Other-passw0rd' }).success,
    ).toBe(false);
  });
});
