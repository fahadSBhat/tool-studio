import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { hash, verify } from 'argon2';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { RedisService } from '../redis/redis.service';
import { ComsService } from '../coms/coms.service';
import type { Envs } from '../config/config';
import { DatabaseService } from '../database/database.service';
import { renderTemplate } from '../email/email.utility';
import { handleDatabaseError } from '../exceptions';
import { OtpService } from '../otp/otp.service';
import { USER_STATUS } from '../constants/user';
import type { User } from '../user/user.entity';
import { UserService } from '../user/user.service';
import type { AuthUser } from '../user/user.types';
import { generateToken, openPayload, sealPayload, sha256Hex } from '../utilities/crypto';
import {
  PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS,
  PASSWORD_RESET_TTL_MS,
  SIGNUP_EMAIL_COOLDOWN_SECONDS,
  SIGNUP_TOKEN_PURPOSE,
  SIGNUP_TOKEN_TTL_SECONDS,
} from './auth.constants';
import type { LoginDto, ResetPasswordDto, SignupDto } from './auth.dto';
import { authTokens } from './auth.entity';
import type { AuthTokenType } from './auth.entity';
import type {
  AccessTokenPayload,
  RefreshTokenPayload,
  SignupTokenPayload,
  TokenPair,
} from './auth.types';

export type AuthResult = { user: AuthUser; tokens: TokenPair };

const INVALID_LINK_MESSAGE = 'This link is invalid or has expired';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHash?: Promise<string>;

  constructor(
    private readonly database: DatabaseService,
    private readonly userService: UserService,
    private readonly comsService: ComsService,
    private readonly otpService: OtpService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<Envs, true>,
    private readonly redis: RedisService,
  ) {}

  async guest(cookies: { access?: string; refresh?: string }): Promise<AuthResult> {
    const existingId = await this.sessionUserId(cookies);
    const existing = existingId ? await this.userService.findById(existingId) : undefined;
    if (existing && existing.status === USER_STATUS.active) {
      return this.startSession(existing);
    }
    const created = await this.userService.create({ kind: 'GUEST' });
    return this.startSession(created);
  }

  async signup({ email }: SignupDto): Promise<void> {
    const existing = await this.userService.findByEmail(email);
    if (existing && existing.status !== USER_STATUS.pending) {
      throw new ConflictException('An account with this email already exists. Sign in instead.');
    }
    if (
      !(await this.reserveEmailCooldown('signup-cooldown', email, SIGNUP_EMAIL_COOLDOWN_SECONDS))
    ) {
      return;
    }
    const payload: SignupTokenPayload = {
      email,
      expiresAt: Date.now() + SIGNUP_TOKEN_TTL_SECONDS * 1000,
    };
    const token = sealPayload(this.signupSecret, SIGNUP_TOKEN_PURPOSE, payload);
    const link = `${this.webAppUrl}/verify-email?token=${encodeURIComponent(token)}`;
    await this.comsService.sendEmail(
      renderTemplate('verifyEmail', email, { link, minutes: SIGNUP_TOKEN_TTL_SECONDS / 60 }),
    );
  }

  async previewSignup(token: string): Promise<{ email: string }> {
    const { email } = this.readSignupToken(token);
    const existing = await this.userService.findByEmail(email);
    if (existing) {
      throw new BadRequestException(INVALID_LINK_MESSAGE);
    }
    return { email };
  }

  /**
   * Creates the member from a valid signup link. When the browser holds a guest session the guest
   * row is claimed in place, so every tool and record keeps its owner.
   */
  async verifyEmail(
    token: string,
    cookies: { access?: string; refresh?: string },
  ): Promise<AuthResult> {
    const { email } = this.readSignupToken(token);
    if (await this.userService.findByEmail(email)) {
      throw new BadRequestException(INVALID_LINK_MESSAGE);
    }
    const guestId = await this.sessionUserId(cookies);
    const guest = guestId ? await this.userService.findById(guestId) : undefined;
    try {
      if (guest?.kind === 'GUEST') {
        const claimed = await this.userService.claimGuest(guest.id, email);
        if (claimed) {
          return this.startSession(claimed);
        }
      }
      const created = await this.userService.create({
        email,
        kind: 'MEMBER',
        status: USER_STATUS.active,
        emailVerifiedAt: new Date(),
      });
      return this.startSession(created);
    } catch (error) {
      if (error instanceof ConflictException) {
        throw new BadRequestException(INVALID_LINK_MESSAGE);
      }
      throw error;
    }
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const saved = await this.userService.setInitialPassword(userId, await hash(password));
    if (!saved) {
      throw new BadRequestException('A password is already set. Use Forgot password to change it.');
    }
  }

  async login({ email, password }: LoginDto): Promise<AuthResult> {
    const user = await this.userService.findByEmail(email);
    const passwordMatches = await this.verifyPassword(user?.passwordHash, password);
    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.startSession(user);
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await this.userService.findByEmail(email);
    if (!user || user.status === USER_STATUS.suspended) {
      return;
    }
    if (
      !(await this.reserveEmailCooldown(
        'reset-cooldown',
        user.email ?? email,
        PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS,
      ))
    ) {
      return;
    }
    const token = await this.createOneTimeToken(user.id, 'PASSWORD_RESET', PASSWORD_RESET_TTL_MS);
    const link = `${this.webAppUrl}/reset-password?token=${encodeURIComponent(token)}`;
    await this.comsService.sendEmail(
      renderTemplate('resetPassword', email, { link, minutes: PASSWORD_RESET_TTL_MS / 60_000 }),
    );
  }

  async previewPasswordReset(token: string): Promise<void> {
    const userId = await this.peekOneTimeToken(token, 'PASSWORD_RESET');
    if (!userId) {
      throw new BadRequestException(INVALID_LINK_MESSAGE);
    }
  }

  async resetPassword({ token, password }: ResetPasswordDto): Promise<void> {
    const userId = await this.consumeOneTimeToken(token, 'PASSWORD_RESET');
    if (!userId) {
      throw new BadRequestException(INVALID_LINK_MESSAGE);
    }
    await this.userService.setPassword(userId, await hash(password));
    await this.userService.markEmailVerified(userId);
  }

  async requestOtp(email: string): Promise<void> {
    const user = await this.userService.findByEmail(email);
    if (!user || user.status === USER_STATUS.suspended) {
      return;
    }
    if (!(await this.otpService.reserveSend(email))) {
      return;
    }
    await this.comsService.sendEmail(
      renderTemplate('loginOtp', email, { code: this.otpService.generate(email) }),
    );
  }

  async verifyOtp(email: string, code: string): Promise<AuthResult> {
    const user = await this.userService.findByEmail(email);
    const isValid = await this.otpService.verify(email, code);
    if (!user || !isValid) {
      throw new UnauthorizedException('Invalid or expired code');
    }
    if (!user.emailVerifiedAt) {
      await this.userService.markEmailVerified(user.id);
    }
    return this.startSession(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const payload = this.readRefreshToken(refreshToken);
    const user = payload ? await this.userService.findById(payload.sub) : undefined;
    if (
      !payload ||
      !user ||
      user.status !== USER_STATUS.active ||
      user.tokenVersion !== payload.v
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    return {
      user: await this.userService.getAuthUserOrFail(user.id),
      tokens: this.issueTokens(user),
    };
  }

  /** Id of the user behind a valid access or refresh cookie, or undefined. Never throws. */
  async sessionUserId(cookies: { access?: string; refresh?: string }): Promise<string | undefined> {
    const { accessTokenSecret } = this.config.get('auth', { infer: true });
    const candidates: Array<{ id: string; v: number }> = [];
    if (cookies.access) {
      try {
        const payload = this.jwtService.verify<AccessTokenPayload>(cookies.access, {
          secret: accessTokenSecret,
          algorithms: ['HS256'],
        });
        if (payload.type === 'access') {
          candidates.push({ id: payload.sub, v: payload.v });
        }
      } catch {
        // expired or invalid access token: fall back to the refresh token
      }
    }
    const refresh = cookies.refresh ? this.readRefreshToken(cookies.refresh) : undefined;
    if (refresh) {
      candidates.push({ id: refresh.sub, v: refresh.v });
    }
    for (const candidate of candidates) {
      const user = await this.userService.findById(candidate.id);
      if (user && user.tokenVersion === candidate.v) {
        return user.id;
      }
    }
    return undefined;
  }

  private readRefreshToken(token: string): RefreshTokenPayload | undefined {
    const { refreshTokenSecret } = this.config.get('auth', { infer: true });
    try {
      const payload = this.jwtService.verify<RefreshTokenPayload>(token, {
        secret: refreshTokenSecret,
        algorithms: ['HS256'],
      });
      return payload.type === 'refresh' ? payload : undefined;
    } catch {
      return undefined;
    }
  }

  private get webAppUrl(): string {
    return this.config.get('webAppUrl', { infer: true });
  }

  private async startSession(user: User): Promise<AuthResult> {
    if (user.status === USER_STATUS.suspended) {
      throw new ForbiddenException('This account is suspended');
    }
    if (user.status === USER_STATUS.pending) {
      throw new ForbiddenException('Verify your email address before signing in');
    }
    await this.userService.recordLogin(user.id);
    const fresh = (await this.userService.findById(user.id)) ?? user;
    return {
      user: await this.userService.getAuthUserOrFail(fresh.id),
      tokens: this.issueTokens(fresh),
    };
  }

  private issueTokens(user: User): TokenPair {
    const { accessTokenSecret, refreshTokenSecret, accessTokenTtl, refreshTokenTtl } =
      this.config.get('auth', { infer: true });
    const accessPayload: AccessTokenPayload = {
      sub: user.id,
      type: 'access',
      v: user.tokenVersion,
    };
    const refreshPayload: RefreshTokenPayload = {
      sub: user.id,
      type: 'refresh',
      v: user.tokenVersion,
    };
    return {
      accessToken: this.jwtService.sign(accessPayload, {
        secret: accessTokenSecret,
        expiresIn: accessTokenTtl,
      }),
      refreshToken: this.jwtService.sign(refreshPayload, {
        secret: refreshTokenSecret,
        expiresIn: refreshTokenTtl,
      }),
    };
  }

  private async verifyPassword(passwordHash: string | null | undefined, password: string) {
    const digest = passwordHash ?? (await this.getDummyHash());
    let matches = false;
    try {
      matches = await verify(digest, password);
    } catch (error) {
      this.logger.warn(`Password verification failed to run: ${String(error)}`);
    }
    return Boolean(passwordHash) && matches;
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= hash(generateToken());
    return this.dummyHash;
  }

  private get signupSecret(): string {
    return this.config.get('auth.signupTokenSecret', { infer: true });
  }

  private readSignupToken(token: string): { email: string } {
    const payload = openPayload(this.signupSecret, SIGNUP_TOKEN_PURPOSE, token) as
      Partial<SignupTokenPayload> | undefined;
    const email = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const isCurrent = typeof payload?.expiresAt === 'number' && payload.expiresAt > Date.now();
    if (!email || !isCurrent) {
      throw new BadRequestException(INVALID_LINK_MESSAGE);
    }
    return { email };
  }

  private async reserveEmailCooldown(
    scope: string,
    email: string,
    seconds: number,
  ): Promise<boolean> {
    const key = this.redis.key('auth', scope, sha256Hex(email));
    const result = await this.redis.client.set(key, '1', 'EX', seconds, 'NX');
    return result === 'OK';
  }

  private async createOneTimeToken(
    userId: string,
    type: AuthTokenType,
    ttlMs: number,
  ): Promise<string> {
    try {
      const token = generateToken();
      await this.database.db.transaction(async (tx) => {
        await tx
          .update(authTokens)
          .set({ consumedAt: new Date() })
          .where(
            and(
              eq(authTokens.userId, userId),
              eq(authTokens.type, type),
              isNull(authTokens.consumedAt),
            ),
          );
        await tx.insert(authTokens).values({
          userId,
          type,
          tokenHash: sha256Hex(token),
          expiresAt: new Date(Date.now() + ttlMs),
        });
      });
      return token;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'auth.createOneTimeToken');
    }
  }

  private async peekOneTimeToken(token: string, type: AuthTokenType) {
    try {
      const [row] = await this.database.db
        .select({ userId: authTokens.userId })
        .from(authTokens)
        .where(
          and(
            eq(authTokens.tokenHash, sha256Hex(token)),
            eq(authTokens.type, type),
            isNull(authTokens.consumedAt),
            gt(authTokens.expiresAt, new Date()),
          ),
        )
        .limit(1);
      return row?.userId;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'auth.peekOneTimeToken');
    }
  }

  private async consumeOneTimeToken(token: string, type: AuthTokenType) {
    try {
      const [row] = await this.database.db
        .update(authTokens)
        .set({ consumedAt: new Date() })
        .where(
          and(
            eq(authTokens.tokenHash, sha256Hex(token)),
            eq(authTokens.type, type),
            isNull(authTokens.consumedAt),
            gt(authTokens.expiresAt, new Date()),
          ),
        )
        .returning({ userId: authTokens.userId });
      return row?.userId;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'auth.consumeOneTimeToken');
    }
  }
}
