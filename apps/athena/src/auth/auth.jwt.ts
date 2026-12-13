import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Envs } from '../config/config';
import { UserService } from '../user/user.service';
import type { AuthUser } from '../user/user.types';
import type { AccessTokenPayload } from './auth.types';
import { extractAccessTokenFromCookie } from './auth.utility';

/** Reads the access token from its cookie or an `Authorization: Bearer` header. */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly userService: UserService;

  constructor(config: ConfigService<Envs, true>, userService: UserService) {
    const { accessTokenSecret, accessTokenCookieName } = config.get('auth', { infer: true });
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        extractAccessTokenFromCookie(accessTokenCookieName),
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: accessTokenSecret,
      algorithms: ['HS256'],
    });
    this.userService = userService;
  }

  async validate(payload: AccessTokenPayload): Promise<AuthUser> {
    if (payload.type !== 'access') {
      throw new UnauthorizedException();
    }
    const user = await this.userService.findAuthUserById(payload.sub);
    if (!user || user.tokenVersion !== payload.v) {
      throw new UnauthorizedException();
    }
    return user;
  }
}
