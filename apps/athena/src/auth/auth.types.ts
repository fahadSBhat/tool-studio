export type AccessTokenPayload = { sub: string; type: 'access'; v: number };
export type RefreshTokenPayload = { sub: string; type: 'refresh'; v: number };
export type SignupTokenPayload = { email: string; expiresAt: number };

export type TokenPair = { accessToken: string; refreshToken: string };

export type CookieCarrier = { cookies?: Record<string, string | undefined> };
