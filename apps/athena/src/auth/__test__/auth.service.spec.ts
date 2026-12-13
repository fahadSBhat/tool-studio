import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../../user/user.entity';
import { sealPayload } from '../../utilities/crypto';
import { SIGNUP_TOKEN_PURPOSE } from '../auth.constants';
import { AuthService } from '../auth.service';

const auth = {
  accessTokenSecret: 'a'.repeat(40),
  refreshTokenSecret: 'r'.repeat(40),
  accessTokenTtl: 900,
  refreshTokenTtl: 604800,
  signupTokenSecret: 's'.repeat(40),
};

const baseUser: User = {
  id: '11111111-1111-4111-8111-111111111111',
  email: null,
  passwordHash: null,
  role: 'USER',
  kind: 'GUEST',
  status: 'ACTIVE',
  displayName: null,
  avatarUrl: null,
  locale: 'en',
  timezone: 'UTC',
  defaultCurrency: null,
  tokenVersion: 0,
  emailVerifiedAt: null,
  lastLoginAt: null,
  claimedAt: null,
  isDeleted: false,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const jwt = new JwtService();
const signAccess = (user: User, v = user.tokenVersion) =>
  jwt.sign({ sub: user.id, type: 'access', v }, { secret: auth.accessTokenSecret, expiresIn: 60 });
const signRefresh = (user: User, v = user.tokenVersion) =>
  jwt.sign(
    { sub: user.id, type: 'refresh', v },
    { secret: auth.refreshTokenSecret, expiresIn: 60 },
  );

function build(users: Partial<Record<string, unknown>> = {}) {
  const userService = {
    findById: vi.fn(),
    findByEmail: vi.fn().mockResolvedValue(undefined),
    create: vi.fn(),
    claimGuest: vi.fn(),
    recordLogin: vi.fn().mockResolvedValue(undefined),
    getAuthUserOrFail: vi.fn().mockImplementation((id: string) => Promise.resolve({ id })),
    ...users,
  };
  const config = {
    get: (key: string) =>
      key === 'auth' ? auth : key === 'auth.signupTokenSecret' ? auth.signupTokenSecret : undefined,
  };
  const service = new AuthService(
    {} as never,
    userService as never,
    { sendEmail: vi.fn() } as never,
    {} as never,
    jwt,
    config as never,
    {} as never,
  );
  return { service, userService };
}

const signupToken = (email: string) =>
  sealPayload(auth.signupTokenSecret, SIGNUP_TOKEN_PURPOSE, {
    email,
    expiresAt: Date.now() + 60_000,
  });

describe('guest sessions', () => {
  let ctx: ReturnType<typeof build>;
  beforeEach(() => {
    ctx = build();
  });

  it('creates a guest when the browser has no session', async () => {
    ctx.userService.create.mockResolvedValue(baseUser);
    ctx.userService.findById.mockResolvedValue(baseUser);

    const result = await ctx.service.guest({});

    expect(ctx.userService.create).toHaveBeenCalledWith({ kind: 'GUEST' });
    expect(result.tokens.accessToken).toBeTruthy();
  });

  it('reuses the existing user instead of creating another guest', async () => {
    ctx.userService.findById.mockResolvedValue(baseUser);

    await ctx.service.guest({ access: signAccess(baseUser) });

    expect(ctx.userService.create).not.toHaveBeenCalled();
  });

  it('issues tokens that carry the token version', async () => {
    const versioned = { ...baseUser, tokenVersion: 4 };
    ctx.userService.findById.mockResolvedValue(versioned);

    const { tokens } = await ctx.service.guest({ access: signAccess(versioned) });

    expect(jwt.decode<{ v: number }>(tokens.accessToken).v).toBe(4);
    expect(jwt.decode<{ v: number }>(tokens.refreshToken).v).toBe(4);
  });
});

describe('claiming a guest on verify-email', () => {
  it('upgrades the guest row in place when a guest session is present', async () => {
    const claimed = {
      ...baseUser,
      email: 'bob@example.com',
      kind: 'MEMBER' as const,
      tokenVersion: 1,
    };
    const { service, userService } = build();
    userService.findById
      .mockResolvedValueOnce(baseUser)
      .mockResolvedValueOnce(baseUser)
      .mockResolvedValue(claimed);
    userService.claimGuest.mockResolvedValue(claimed);

    const result = await service.verifyEmail(signupToken('bob@example.com'), {
      access: signAccess(baseUser),
    });

    expect(userService.claimGuest).toHaveBeenCalledWith(baseUser.id, 'bob@example.com');
    expect(userService.create).not.toHaveBeenCalled();
    expect(jwt.decode<{ sub: string; v: number }>(result.tokens.accessToken)).toMatchObject({
      sub: baseUser.id,
      v: 1,
    });
  });

  it('creates a new member when there is no guest session', async () => {
    const created = {
      ...baseUser,
      id: '22222222-2222-4222-8222-222222222222',
      email: 'eve@example.com',
      kind: 'MEMBER' as const,
    };
    const { service, userService } = build();
    userService.create.mockResolvedValue(created);
    userService.findById.mockResolvedValue(created);

    await service.verifyEmail(signupToken('eve@example.com'), {});

    expect(userService.claimGuest).not.toHaveBeenCalled();
    expect(userService.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'eve@example.com', kind: 'MEMBER', status: 'ACTIVE' }),
    );
  });

  it('rejects a link for an email that already has an account', async () => {
    const { service, userService } = build();
    userService.findByEmail.mockResolvedValue({ ...baseUser, email: 'bob@example.com' });

    await expect(service.verifyEmail(signupToken('bob@example.com'), {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('turns a lost claim race into an invalid link, not a 409', async () => {
    const { service, userService } = build();
    userService.findById.mockResolvedValue(baseUser);
    userService.claimGuest.mockRejectedValue(new ConflictException('Email already registered'));

    await expect(
      service.verifyEmail(signupToken('bob@example.com'), { access: signAccess(baseUser) }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a tampered or garbage link', async () => {
    const { service } = build();

    await expect(service.verifyEmail('x'.repeat(60), {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('token version', () => {
  it('refresh rejects a token issued before the version was bumped', async () => {
    const bumped = { ...baseUser, tokenVersion: 2 };
    const { service, userService } = build();
    userService.findById.mockResolvedValue(bumped);

    await expect(service.refresh(signRefresh(bumped, 1))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refresh accepts a token that matches the current version', async () => {
    const current = { ...baseUser, tokenVersion: 2 };
    const { service, userService } = build();
    userService.findById.mockResolvedValue(current);

    await expect(service.refresh(signRefresh(current, 2))).resolves.toHaveProperty('tokens');
  });

  it('refresh rejects an access token used as a refresh token', async () => {
    const { service, userService } = build();
    userService.findById.mockResolvedValue(baseUser);

    await expect(service.refresh(signAccess(baseUser))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('a stale cookie is not treated as an existing session', async () => {
    const bumped = { ...baseUser, tokenVersion: 3 };
    const { service, userService } = build();
    userService.findById.mockResolvedValue(bumped);

    await expect(service.sessionUserId({ access: signAccess(bumped, 2) })).resolves.toBeUndefined();
  });
});
