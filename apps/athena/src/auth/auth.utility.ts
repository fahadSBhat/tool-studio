import type { FastifyReply } from 'fastify';
import type { Envs } from '../config/config';
import type { CookieCarrier, TokenPair } from './auth.types';

type CookieOptions = NonNullable<Parameters<FastifyReply['setCookie']>[2]>;
type AuthConfig = Pick<
  Envs['auth'],
  | 'accessTokenCookieName'
  | 'refreshTokenCookieName'
  | 'accessTokenTtl'
  | 'refreshTokenTtl'
  | 'refreshCookiePath'
  | 'cookieDomain'
  | 'cookieSameSite'
>;

function baseCookieOptions(auth: AuthConfig, isProduction: boolean): CookieOptions {
  return {
    httpOnly: true,
    // SameSite=None is only accepted by browsers together with Secure.
    secure: isProduction || auth.cookieSameSite === 'none',
    sameSite: auth.cookieSameSite,
    domain: auth.cookieDomain,
  };
}

/** passport-jwt extractor that reads the access token from its cookie. */
export function extractAccessTokenFromCookie(cookieName: string) {
  return (request: CookieCarrier): string | null => request.cookies?.[cookieName] ?? null;
}

/** Sets both session cookies. `maxAge` is in seconds. The refresh cookie is path-restricted. */
export function setAuthCookies(
  reply: FastifyReply,
  tokens: TokenPair,
  auth: AuthConfig,
  isProduction: boolean,
): void {
  const base = baseCookieOptions(auth, isProduction);
  reply.setCookie(auth.accessTokenCookieName, tokens.accessToken, {
    ...base,
    path: '/',
    maxAge: auth.accessTokenTtl,
  });
  reply.setCookie(auth.refreshTokenCookieName, tokens.refreshToken, {
    ...base,
    path: auth.refreshCookiePath,
    maxAge: auth.refreshTokenTtl,
  });
}

export function clearAuthCookies(
  reply: FastifyReply,
  auth: AuthConfig,
  isProduction: boolean,
): void {
  const base = baseCookieOptions(auth, isProduction);
  reply.clearCookie(auth.accessTokenCookieName, { ...base, path: '/' });
  reply.clearCookie(auth.refreshTokenCookieName, { ...base, path: auth.refreshCookiePath });
}
