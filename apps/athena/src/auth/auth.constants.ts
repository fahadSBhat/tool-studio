export const IS_PUBLIC_ROUTE_KEY = 'auth:isPublic';
export const IS_UNPROTECTED_KEY = 'auth:isUnprotected';
export const ROLES_KEY = 'auth:roles';
export const GROUPS_KEY = 'auth:groups';
export const STAFF_KEY = 'auth:staff';

export const SIGNUP_TOKEN_TTL_SECONDS = 60 * 60;
export const SIGNUP_EMAIL_COOLDOWN_SECONDS = 60;
export const SIGNUP_TOKEN_PURPOSE = 'signup';
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS = 60;

/** Tighter limit for credential and email-sending routes (applies to the `long` window). */
export const AUTH_STRICT_THROTTLE = { long: { limit: 10, ttl: 60_000 } };

export const GENERIC_ACCEPTED_MESSAGE =
  'If the request can be processed, an email is on its way. Check your inbox.';
