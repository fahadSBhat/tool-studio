import { describe, expect, it } from 'vitest';

import { loginSchema } from '../login.schema';

describe('loginSchema', () => {
  it('accepts a valid email and password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'longenough' }).success).toBe(true);
  });

  it('rejects a bad email and a short password', () => {
    const result = loginSchema.safeParse({ email: 'nope', password: 'short' });
    expect(result.success).toBe(false);
  });
});
