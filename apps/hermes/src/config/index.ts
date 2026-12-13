export const getEnvs = () => ({
  host: process.env.NEXT_PUBLIC_HOST ?? 'http://localhost:3001',
  apiHost: process.env.NEXT_PUBLIC_API_HOST ?? 'http://localhost:3000',
  accessTokenCookieName: process.env.ACCESS_TOKEN_COOKIE_NAME ?? 'actn',
  refreshTokenCookieName: process.env.REFRESH_TOKEN_COOKIE_NAME ?? 'rfrn',
});
