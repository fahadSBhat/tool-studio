import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Envs } from '../config/config';
import { RedisService } from '../redis/redis.service';
import { sha256Hex } from '../utilities/crypto';
import {
  OTP_ATTEMPT_WINDOW_SECONDS,
  OTP_CONFIG,
  OTP_MAX_FAILED_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_USED_CODE_TTL_SECONDS,
} from './otp.constants';
import { createTotp } from './otp.utility';

/** Email OTP (TOTP) with a resend cooldown, a failed-attempt lockout and single-use codes. */
@Injectable()
export class OtpService {
  private readonly secret: string;

  constructor(
    config: ConfigService<Envs, true>,
    private readonly redis: RedisService,
  ) {
    this.secret = config.get('auth.otpSecret', { infer: true });
  }

  generate(email: string): string {
    return createTotp(this.secret, email).generate();
  }

  /** Reserves the right to send an OTP email. Returns false while the cooldown is running. */
  async reserveSend(email: string): Promise<boolean> {
    const key = this.redis.key('otp', 'cooldown', sha256Hex(email));
    const result = await this.redis.client.set(key, '1', 'EX', OTP_RESEND_COOLDOWN_SECONDS, 'NX');
    return result === 'OK';
  }

  /** Checks a code. Throws 429 after too many failures. A correct code can be used only once. */
  async verify(email: string, code: string): Promise<boolean> {
    const emailHash = sha256Hex(email);
    const attemptsKey = this.redis.key('otp', 'attempts', emailHash);

    const attempts = Number((await this.redis.client.get(attemptsKey)) ?? 0);
    if (attempts >= OTP_MAX_FAILED_ATTEMPTS) {
      throw new HttpException('Too many attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const isValid =
      createTotp(this.secret, email).validate({ token: code, window: OTP_CONFIG.window }) !== null;
    if (!isValid) {
      const failures = await this.redis.client.incr(attemptsKey);
      if (failures === 1) {
        await this.redis.client.expire(attemptsKey, OTP_ATTEMPT_WINDOW_SECONDS);
      }
      return false;
    }

    const usedKey = this.redis.key('otp', 'used', emailHash, code);
    const firstUse = await this.redis.client.set(
      usedKey,
      '1',
      'EX',
      OTP_USED_CODE_TTL_SECONDS,
      'NX',
    );
    if (firstUse !== 'OK') {
      return false;
    }
    await this.redis.client.del(attemptsKey);
    return true;
  }
}
