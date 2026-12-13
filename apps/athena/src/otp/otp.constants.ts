export const OTP_CONFIG = {
  algorithm: 'SHA1',
  digits: 6,
  /** Seconds per TOTP step. With `window: 1` a code stays valid for 2 to 4 minutes. */
  period: 120,
  window: 1,
  issuer: 'Tool Studio',
} as const;

/** Failed verifications allowed per email before it is locked out for the window below. */
export const OTP_MAX_FAILED_ATTEMPTS = 5;
export const OTP_ATTEMPT_WINDOW_SECONDS = 10 * 60;

/** Minimum time between two OTP emails to the same address. */
export const OTP_RESEND_COOLDOWN_SECONDS = 30;

/** Long enough to cover every step a used code could still be accepted in. */
export const OTP_USED_CODE_TTL_SECONDS = OTP_CONFIG.period * (2 * OTP_CONFIG.window + 1);
