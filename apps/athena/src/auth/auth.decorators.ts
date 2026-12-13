import type { UserRole } from '@studio/themis';
import { SetMetadata } from '@nestjs/common';
import type { GroupName } from '../constants/groups';
import {
  GROUPS_KEY,
  IS_PUBLIC_ROUTE_KEY,
  IS_UNPROTECTED_KEY,
  ROLES_KEY,
  STAFF_KEY,
} from './auth.constants';

/** No authentication needed. Everything else is protected by default. */
export function Public() {
  return SetMetadata(IS_PUBLIC_ROUTE_KEY, true);
}

/** Requires a valid session, but not an active account (pending or suspended users pass). */
export function Unprotected() {
  return SetMetadata(IS_UNPROTECTED_KEY, true);
}

/** The user's role must be one of these. */
export function Roles(...roles: UserRole[]) {
  return SetMetadata(ROLES_KEY, roles);
}

/** The user must belong to at least one of these groups. */
export function Groups(...groups: GroupName[]) {
  return SetMetadata(GROUPS_KEY, groups);
}

/** The user must belong to the `staff` group. Combine with `@Groups()` to require both. */
export function Staff() {
  return SetMetadata(STAFF_KEY, true);
}
