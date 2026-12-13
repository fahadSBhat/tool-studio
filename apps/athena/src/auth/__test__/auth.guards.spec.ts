import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { GROUPS } from '../../constants/groups';
import type { AuthUser } from '../../user/user.types';
import { Groups, Public, Roles, Staff, Unprotected } from '../auth.decorators';
import { GroupsGuard, RolesGuard, UnProtectedGuard } from '../auth.guards';

class Fixture {
  open() {
    return 'open';
  }

  @Roles('ADMIN')
  adminOnly() {
    return 'admin';
  }

  @Roles('USER')
  members() {
    return 'members';
  }

  @Groups(GROUPS.usersAdmin, GROUPS.superAdmin)
  anyOfGroups() {
    return 'groups';
  }

  @Staff()
  staffOnly() {
    return 'staff';
  }

  @Staff()
  @Groups(GROUPS.usersAdmin)
  staffAndGroup() {
    return 'both';
  }

  @Public()
  publicRoute() {
    return 'public';
  }

  @Unprotected()
  unprotectedRoute() {
    return 'unprotected';
  }
}

function userWith(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: '5f5b4d2e-6a43-4b2b-9d3c-0d7b0f9f7a11',
    email: 'user@example.com',
    role: 'USER',
    kind: 'MEMBER',
    status: 'ACTIVE',
    displayName: null,
    avatarUrl: null,
    locale: 'en',
    timezone: 'UTC',
    defaultCurrency: null,
    tokenVersion: 0,
    claimedAt: null,
    emailVerifiedAt: null,
    lastLoginAt: null,
    isDeleted: false,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    groups: [],
    hasPassword: true,
    ...overrides,
  };
}

function contextFor(handler: keyof Fixture, user?: AuthUser): ExecutionContext {
  return {
    getHandler: () => Fixture.prototype[handler],
    getClass: () => Fixture,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows routes without @Roles()', () => {
    expect(guard.canActivate(contextFor('open', userWith()))).toBe(true);
  });

  it('allows a user whose role is listed', () => {
    expect(guard.canActivate(contextFor('adminOnly', userWith({ role: 'ADMIN' })))).toBe(true);
    expect(guard.canActivate(contextFor('members', userWith({ role: 'USER' })))).toBe(true);
  });

  it('rejects a user whose role is not listed', () => {
    expect(guard.canActivate(contextFor('adminOnly', userWith({ role: 'USER' })))).toBe(false);
  });

  it('rejects when there is no user', () => {
    expect(guard.canActivate(contextFor('adminOnly'))).toBe(false);
  });
});

describe('GroupsGuard', () => {
  const guard = new GroupsGuard(new Reflector());

  it('allows routes without @Groups() or @Staff()', () => {
    expect(guard.canActivate(contextFor('open', userWith()))).toBe(true);
  });

  it('allows a member of any listed group', () => {
    const user = userWith({ groups: [GROUPS.superAdmin] });
    expect(guard.canActivate(contextFor('anyOfGroups', user))).toBe(true);
  });

  it('rejects a user in none of the listed groups', () => {
    const user = userWith({ groups: [GROUPS.usageViewer] });
    expect(guard.canActivate(contextFor('anyOfGroups', user))).toBe(false);
  });

  it('requires the staff group for @Staff()', () => {
    expect(guard.canActivate(contextFor('staffOnly', userWith({ groups: [GROUPS.staff] })))).toBe(
      true,
    );
    expect(
      guard.canActivate(contextFor('staffOnly', userWith({ groups: [GROUPS.usersAdmin] }))),
    ).toBe(false);
  });

  it('requires both the staff group and a listed group when combined', () => {
    const both = userWith({ groups: [GROUPS.staff, GROUPS.usersAdmin] });
    const onlyStaff = userWith({ groups: [GROUPS.staff] });
    const onlyGroup = userWith({ groups: [GROUPS.usersAdmin] });

    expect(guard.canActivate(contextFor('staffAndGroup', both))).toBe(true);
    expect(guard.canActivate(contextFor('staffAndGroup', onlyStaff))).toBe(false);
    expect(guard.canActivate(contextFor('staffAndGroup', onlyGroup))).toBe(false);
  });

  it('rejects when there is no user', () => {
    expect(guard.canActivate(contextFor('staffOnly'))).toBe(false);
  });
});

describe('UnProtectedGuard', () => {
  const guard = new UnProtectedGuard(new Reflector());

  it('allows active accounts', () => {
    expect(guard.canActivate(contextFor('open', userWith({ status: 'ACTIVE' })))).toBe(true);
  });

  it.each(['PENDING', 'SUSPENDED'] as const)('rejects %s accounts', (status) => {
    expect(() => guard.canActivate(contextFor('open', userWith({ status })))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects requests without a user', () => {
    expect(() => guard.canActivate(contextFor('open'))).toThrow(ForbiddenException);
  });

  it('lets @Public() and @Unprotected() routes through', () => {
    expect(guard.canActivate(contextFor('publicRoute'))).toBe(true);
    expect(guard.canActivate(contextFor('unprotectedRoute', userWith({ status: 'PENDING' })))).toBe(
      true,
    );
  });
});
