import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Envs } from '../config/config';
import { ZodValidationPipe } from '../pipes';
import { AUTH_STRICT_THROTTLE, GENERIC_ACCEPTED_MESSAGE } from './auth.constants';
import { Public, Unprotected } from './auth.decorators';
import {
  emailOnlySchema,
  loginSchema,
  resetPasswordPreviewSchema,
  resetPasswordSchema,
  setPasswordSchema,
  signupSchema,
  verifyEmailSchema,
  verifyOtpSchema,
} from './auth.dto';
import type {
  EmailOnlyDto,
  LoginDto,
  ResetPasswordDto,
  ResetPasswordPreviewDto,
  SetPasswordDto,
  SignupDto,
  VerifyEmailDto,
  VerifyOtpDto,
} from './auth.dto';
import { AuthService } from './auth.service';
import type { AuthResult } from './auth.service';
import { clearAuthCookies, setAuthCookies } from './auth.utility';

@Controller({ version: '1', path: 'auth' })
export class AuthController {
  private readonly auth: Envs['auth'];
  private readonly isProduction: boolean;

  constructor(
    private readonly authService: AuthService,
    config: ConfigService<Envs, true>,
  ) {
    this.auth = config.get('auth', { infer: true });
    this.isProduction = config.get('isProduction', { infer: true });
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('guest')
  @HttpCode(200)
  async guest(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    return this.respondWithSession(
      reply,
      await this.authService.guest(this.sessionCookies(request)),
    );
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('signup')
  @HttpCode(202)
  async signup(@Body(new ZodValidationPipe(signupSchema)) body: SignupDto) {
    await this.authService.signup(body);
    return { message: GENERIC_ACCEPTED_MESSAGE };
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('verify-email/preview')
  @HttpCode(200)
  previewVerifyEmail(@Body(new ZodValidationPipe(verifyEmailSchema)) body: VerifyEmailDto) {
    return this.authService.previewSignup(body.token);
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('verify-email')
  @HttpCode(200)
  async verifyEmail(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(verifyEmailSchema)) body: VerifyEmailDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.respondWithSession(
      reply,
      await this.authService.verifyEmail(body.token, this.sessionCookies(request)),
    );
  }

  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('password')
  @HttpCode(200)
  async setPassword(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(setPasswordSchema)) body: SetPasswordDto,
  ) {
    await this.authService.setPassword(request.user.id, body.password);
    return { message: 'Password saved' };
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.respondWithSession(reply, await this.authService.login(body));
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('forgot-password')
  @HttpCode(202)
  async forgotPassword(@Body(new ZodValidationPipe(emailOnlySchema)) body: EmailOnlyDto) {
    await this.authService.forgotPassword(body.email);
    return { message: GENERIC_ACCEPTED_MESSAGE };
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('reset-password/preview')
  @HttpCode(200)
  async previewResetPassword(
    @Body(new ZodValidationPipe(resetPasswordPreviewSchema)) body: ResetPasswordPreviewDto,
  ) {
    await this.authService.previewPasswordReset(body.token);
    return { valid: true };
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(@Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordDto) {
    await this.authService.resetPassword(body);
    return { message: 'Password updated. You can sign in now.' };
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('otp/request')
  @HttpCode(202)
  async requestOtp(@Body(new ZodValidationPipe(emailOnlySchema)) body: EmailOnlyDto) {
    await this.authService.requestOtp(body.email);
    return { message: GENERIC_ACCEPTED_MESSAGE };
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('otp/verify')
  @HttpCode(200)
  async verifyOtp(
    @Body(new ZodValidationPipe(verifyOtpSchema)) body: VerifyOtpDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.respondWithSession(reply, await this.authService.verifyOtp(body.email, body.otp));
  }

  @Public()
  @Throttle(AUTH_STRICT_THROTTLE)
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const refreshToken = request.cookies[this.auth.refreshTokenCookieName];
    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }
    return this.respondWithSession(reply, await this.authService.refresh(refreshToken));
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) reply: FastifyReply) {
    clearAuthCookies(reply, this.auth, this.isProduction);
    return { message: 'Signed out' };
  }

  @Unprotected()
  @Get('me')
  me(@Req() request: FastifyRequest) {
    return { user: request.user };
  }

  private sessionCookies(request: FastifyRequest) {
    return {
      access: request.cookies[this.auth.accessTokenCookieName],
      refresh: request.cookies[this.auth.refreshTokenCookieName],
    };
  }

  private respondWithSession(reply: FastifyReply, { user, tokens }: AuthResult) {
    setAuthCookies(reply, tokens, this.auth, this.isProduction);
    return { user };
  }
}
