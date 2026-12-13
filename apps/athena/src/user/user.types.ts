import type { User } from './user.entity';

/** A user as exposed by the API: never includes the password hash. */
export type PublicUser = Omit<User, 'passwordHash'>;

/** The authenticated principal on `request.user`: the user plus the names of their groups. */
export type AuthUser = PublicUser & { groups: string[]; hasPassword: boolean };
