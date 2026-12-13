import type { AuthUser } from '../user/user.types';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by the JWT strategy for authenticated requests. */
    user: AuthUser;
  }
}
