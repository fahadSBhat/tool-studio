import { createHmac } from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import { OTP_CONFIG } from './otp.constants';

/** Derives a per-email TOTP from the master secret, so no OTP state has to be stored. */
export function createTotp(masterSecret: string, email: string): TOTP {
  const key = createHmac('sha256', masterSecret).update(`email-otp:${email}`).digest('hex');
  return new TOTP({
    issuer: OTP_CONFIG.issuer,
    label: email,
    algorithm: OTP_CONFIG.algorithm,
    digits: OTP_CONFIG.digits,
    period: OTP_CONFIG.period,
    secret: Secret.fromHex(key),
  });
}
