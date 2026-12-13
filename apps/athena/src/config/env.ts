import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);
const positiveInt = z.coerce.number().int().positive();
const bool = z.stringbool();
const secret = z.string().min(32, 'must be at least 32 characters');

/** Raw environment variables (strings in, typed values out). Defaults are dev-friendly only. */
export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: port.default(3000),
  APP_NAME: z.string().min(1).default('athena'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Base URL of the web app. Used to build links in emails. */
  WEB_APP_URL: z.url().default('http://localhost:3001'),
  /** Comma separated list of allowed CORS origins. */
  CORS_ORIGINS: z.string().default('http://localhost:3001,http://localhost:3002'),
  /** Set to true when running behind a reverse proxy so `request.ip` is the client IP. */
  TRUST_PROXY: bool.default(false),

  DATABASE_HOST: z.string().min(1),
  DATABASE_PORT: port.default(5432),
  DATABASE_USER: z.string().min(1),
  DATABASE_PASSWORD: z.string().min(1),
  DATABASE_NAME: z.string().min(1),
  DATABASE_SSL: bool.default(false),
  DATABASE_POOL_MAX: positiveInt.default(10),

  REDIS_HOST: z.string().min(1).default('localhost'),
  REDIS_PORT: port.default(6379),
  REDIS_USERNAME: z.string().min(1).optional(),
  REDIS_PASSWORD: z.string().min(1).optional(),
  /** Default cache TTL in seconds. */
  REDIS_TTL: positiveInt.default(60),
  REDIS_PREFIX: z.string().default('studio:'),

  /** Throttle windows are in milliseconds. */
  THROTTLE_SHORT_TTL: positiveInt.default(5_000),
  THROTTLE_SHORT_LIMIT: positiveInt.default(15),
  THROTTLE_MEDIUM_TTL: positiveInt.default(10_000),
  THROTTLE_MEDIUM_LIMIT: positiveInt.default(30),
  THROTTLE_LONG_TTL: positiveInt.default(60_000),
  THROTTLE_LONG_LIMIT: positiveInt.default(100),

  ACCESS_TOKEN_SECRET: secret,
  REFRESH_TOKEN_SECRET: secret,
  /** Token lifetimes in seconds. */
  ACCESS_TOKEN_TTL_SECONDS: positiveInt.default(15 * 60),
  REFRESH_TOKEN_TTL_SECONDS: positiveInt.default(7 * 24 * 60 * 60),
  ACCESS_TOKEN_COOKIE_NAME: z.string().min(1).default('actn'),
  REFRESH_TOKEN_COOKIE_NAME: z.string().min(1).default('rfrn'),
  /** Path of the refresh cookie. / lets the web app refresh sessions during server rendering. */
  AUTH_REFRESH_COOKIE_PATH: z.string().startsWith('/').default('/'),
  AUTH_COOKIE_DOMAIN: z.string().min(1).optional(),
  AUTH_COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  /** Signs the cookies set through @fastify/cookie (including the CSRF secret cookie). */
  COOKIE_SECRET: secret,
  /** Derives the per-email TOTP secrets for email OTP login. */
  OTP_SECRET: secret,
  /** Signs the emailed signup link. Must not be shared with any other secret. */
  SIGNUP_TOKEN_SECRET: secret,

  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: port.default(587),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  SMTP_SECURE: bool.default(false),
  SMTP_FROM: z.string().min(3).optional(),

  RESEND_API_KEY: z.string().min(1).optional(),
  RESEND_FROM: z.string().min(3).default('Tool Studio <no-reply@toolstudio.local>'),

  /** Gemini Developer API key from aistudio.google.com/apikey. Unset until the agent is built. */
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).optional(),

  /** Bull Board (/api/bullmq) stays disabled until both are set. */
  BULL_BOARD_USER: z.string().min(1).optional(),
  BULL_BOARD_PASSWORD: z.string().min(12).optional(),
});

export const envSchema = baseEnvSchema.superRefine((env, ctx) => {
  if (env.ACCESS_TOKEN_SECRET === env.REFRESH_TOKEN_SECRET) {
    ctx.addIssue({
      code: 'custom',
      path: ['REFRESH_TOKEN_SECRET'],
      message: 'must differ from ACCESS_TOKEN_SECRET',
    });
  }
  const otherSecrets = [
    env.ACCESS_TOKEN_SECRET,
    env.REFRESH_TOKEN_SECRET,
    env.COOKIE_SECRET,
    env.OTP_SECRET,
  ];
  if (otherSecrets.includes(env.SIGNUP_TOKEN_SECRET)) {
    ctx.addIssue({
      code: 'custom',
      path: ['SIGNUP_TOKEN_SECRET'],
      message: 'must differ from every other secret',
    });
  }
  if (env.NODE_ENV === 'production' && !env.RESEND_API_KEY) {
    ctx.addIssue({
      code: 'custom',
      path: ['RESEND_API_KEY'],
      message: 'is required in production',
    });
  }
});

/** Only the variables needed to open a database connection (migrations, seed, drizzle-kit). */
export const databaseEnvSchema = baseEnvSchema.pick({
  NODE_ENV: true,
  DATABASE_HOST: true,
  DATABASE_PORT: true,
  DATABASE_USER: true,
  DATABASE_PASSWORD: true,
  DATABASE_NAME: true,
  DATABASE_SSL: true,
  DATABASE_POOL_MAX: true,
});

export type RawEnv = z.output<typeof envSchema>;

export class EnvValidationError extends Error {
  constructor(details: string) {
    super(`Invalid environment configuration:\n${details}`);
    this.name = 'EnvValidationError';
  }
}

/** Treat `KEY=` (empty) like an unset variable so defaults and `.optional()` behave. */
function withoutEmptyValues(source: Record<string, string | undefined>) {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
}

/** Parses `source` with `schema`; throws an EnvValidationError with a readable summary. */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  source: Record<string, string | undefined> = process.env,
): z.output<T> {
  const result = schema.safeParse(withoutEmptyValues(source));
  if (!result.success) {
    throw new EnvValidationError(z.prettifyError(result.error));
  }
  return result.data;
}
