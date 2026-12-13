import { databaseEnvSchema, envSchema, parseEnv } from './env';
import type { RawEnv } from './env';
import { loadEnvFiles } from './load-env';

/** Builds the typed, nested config object from validated env values. */
export function buildEnvs(env: RawEnv) {
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    port: env.PORT,
    appName: env.APP_NAME,
    logLevel: env.LOG_LEVEL,
    webAppUrl: env.WEB_APP_URL.replace(/\/+$/, ''),
    trustProxy: env.TRUST_PROXY,
    cors: {
      origins: env.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    },
    database: {
      host: env.DATABASE_HOST,
      port: env.DATABASE_PORT,
      user: env.DATABASE_USER,
      password: env.DATABASE_PASSWORD,
      name: env.DATABASE_NAME,
      ssl: env.DATABASE_SSL,
      poolMax: env.DATABASE_POOL_MAX,
    },
    redis: {
      host: env.REDIS_HOST,
      port: env.REDIS_PORT,
      username: env.REDIS_USERNAME,
      password: env.REDIS_PASSWORD,
      /** Default cache TTL in seconds. */
      ttl: env.REDIS_TTL,
      prefix: env.REDIS_PREFIX,
    },
    throttle: {
      short: { ttl: env.THROTTLE_SHORT_TTL, limit: env.THROTTLE_SHORT_LIMIT },
      medium: { ttl: env.THROTTLE_MEDIUM_TTL, limit: env.THROTTLE_MEDIUM_LIMIT },
      long: { ttl: env.THROTTLE_LONG_TTL, limit: env.THROTTLE_LONG_LIMIT },
    },
    auth: {
      accessTokenSecret: env.ACCESS_TOKEN_SECRET,
      refreshTokenSecret: env.REFRESH_TOKEN_SECRET,
      /** Seconds. */
      accessTokenTtl: env.ACCESS_TOKEN_TTL_SECONDS,
      /** Seconds. */
      refreshTokenTtl: env.REFRESH_TOKEN_TTL_SECONDS,
      accessTokenCookieName: env.ACCESS_TOKEN_COOKIE_NAME,
      refreshTokenCookieName: env.REFRESH_TOKEN_COOKIE_NAME,
      refreshCookiePath: env.AUTH_REFRESH_COOKIE_PATH,
      cookieDomain: env.AUTH_COOKIE_DOMAIN,
      cookieSameSite: env.AUTH_COOKIE_SAMESITE,
      cookieSecret: env.COOKIE_SECRET,
      otpSecret: env.OTP_SECRET,
      signupTokenSecret: env.SIGNUP_TOKEN_SECRET,
    },
    smtp: {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      user: env.SMTP_USER,
      password: env.SMTP_PASSWORD,
      secure: env.SMTP_SECURE,
      from: env.SMTP_FROM ?? env.RESEND_FROM,
    },
    resend: {
      apiKey: env.RESEND_API_KEY,
      from: env.RESEND_FROM,
    },
    ai: {
      apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY,
      model: env.GEMINI_MODEL,
    },
    bullBoard: {
      user: env.BULL_BOARD_USER,
      password: env.BULL_BOARD_PASSWORD,
    },
  };
}

export type Envs = ReturnType<typeof buildEnvs>;

let cached: Envs | undefined;

/** Validated config, built once from `process.env` (after loading `.env.local` / `.env`). */
export function getEnvs(): Envs {
  if (!cached) {
    loadEnvFiles();
    cached = buildEnvs(parseEnv(envSchema));
  }
  return cached;
}

/** Database settings only, for scripts that must not require the full app environment. */
export function getDatabaseEnvs() {
  loadEnvFiles();
  const env = parseEnv(databaseEnvSchema);
  return {
    host: env.DATABASE_HOST,
    port: env.DATABASE_PORT,
    user: env.DATABASE_USER,
    password: env.DATABASE_PASSWORD,
    name: env.DATABASE_NAME,
    ssl: env.DATABASE_SSL,
    poolMax: env.DATABASE_POOL_MAX,
    isDevelopment: env.NODE_ENV === 'development',
  };
}
