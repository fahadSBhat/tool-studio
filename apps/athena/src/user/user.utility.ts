import type { User } from './user.entity';
import type { PublicUser } from './user.types';

/** Removes fields that must never leave the API. */
export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _passwordHash, ...publicUser } = user;
  return publicUser;
}
