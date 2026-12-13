import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard as PassportAuthGuard } from '@nestjs/passport';
import type { UserRole } from '@studio/themis';
import { GROUPS } from '../constants/groups';
import type { GroupName } from '../constants/groups';
import { USER_STATUS } from '../constants/user';
import type { AuthUser } from '../user/user.types';
import {
  GROUPS_KEY,
  IS_PUBLIC_ROUTE_KEY,
  IS_UNPROTECTED_KEY,
  ROLES_KEY,
  STAFF_KEY,
} from './auth.constants';

type RequestWithUser = { user?: AuthUser };

function readMetadata<T>(reflector: Reflector, key: string, context: ExecutionContext) {
  return reflector.getAllAndOverride<T | undefined>(key, [
    context.getHandler(),
    context.getClass(),
  ]);
}

/** Validates the JWT (cookie or Bearer header) and loads the user. Skipped for `@Public()`. */
@Injectable()
export class AuthGuard extends PassportAuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override canActivate(context: ExecutionContext) {
    if (readMetadata<boolean>(this.reflector, IS_PUBLIC_ROUTE_KEY, context)) {
      return true;
    }
    return super.canActivate(context);
  }
}

/**
 * Rejects principals that are not an active account (no user, pending or suspended), unless the
 * route is `@Public()` or `@Unprotected()`.
 */
@Injectable()
export class UnProtectedGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (
      readMetadata<boolean>(this.reflector, IS_PUBLIC_ROUTE_KEY, context) ||
      readMetadata<boolean>(this.reflector, IS_UNPROTECTED_KEY, context)
    ) {
      return true;
    }
    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    if (user?.status !== USER_STATUS.active) {
      throw new ForbiddenException('Your account is not active');
    }
    return true;
  }
}

/** `@Roles(...)`: the user's role must be one of the listed roles. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = readMetadata<UserRole[]>(this.reflector, ROLES_KEY, context);
    if (requiredRoles === undefined) {
      return true;
    }
    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    return user !== undefined && requiredRoles.includes(user.role);
  }
}

/**
 * `@Groups(...)`: the user must be in at least one listed group.
 * `@Staff()`: the user must be in the staff group. Using both requires both.
 */
@Injectable()
export class GroupsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredGroups = readMetadata<GroupName[]>(this.reflector, GROUPS_KEY, context);
    const requireStaff = readMetadata<boolean>(this.reflector, STAFF_KEY, context) === true;
    if (requiredGroups === undefined && !requireStaff) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    if (!user) {
      return false;
    }
    const memberships = new Set(user.groups);

    if (requireStaff && !memberships.has(GROUPS.staff)) {
      return false;
    }
    if (requiredGroups !== undefined && !requiredGroups.some((group) => memberships.has(group))) {
      return false;
    }
    return true;
  }
}
