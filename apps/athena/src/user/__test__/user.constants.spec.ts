import { USER_KINDS, USER_ROLES } from '@studio/themis';
import { describe, expect, it } from 'vitest';
import { USER_KIND_VALUES, USER_ROLE_VALUES } from '../user.constants';

describe('user constants', () => {
  it('keeps the user_role enum in sync with @studio/themis', () => {
    expect([...USER_ROLE_VALUES].sort()).toEqual(Object.values(USER_ROLES).sort());
  });

  it('keeps the user_kind enum in sync with @studio/themis', () => {
    expect([...USER_KIND_VALUES].sort()).toEqual(Object.values(USER_KINDS).sort());
  });
});
