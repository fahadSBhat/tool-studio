import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, ilike, isNull, sql } from 'drizzle-orm';
import { CacheEvict, Cacheable } from '../cache/cache.decorators';
import { DatabaseService } from '../database/database.service';
import { groups, userGroups } from '../group/group.entity';
import { handleDatabaseError, isUniqueViolation } from '../exceptions';
import { escapeLike } from '../utilities/sql';
import { AUTH_USER_CACHE_NAMESPACE, AUTH_USER_CACHE_TTL_MS } from './user.constants';
import type { ListUsersQuery } from './user.dto';
import { users } from './user.entity';
import type { NewUser, User } from './user.entity';
import type { AuthUser } from './user.types';
import { toPublicUser } from './user.utility';

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(private readonly database: DatabaseService) {}

  /** Active (not soft-deleted) user by email. Includes the password hash: keep it internal. */
  async findByEmail(email: string): Promise<User | undefined> {
    try {
      const [user] = await this.database.db
        .select()
        .from(users)
        .where(and(eq(users.email, email), eq(users.isDeleted, false)))
        .limit(1);
      return user;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'user.findByEmail');
    }
  }

  async findById(id: string): Promise<User | undefined> {
    try {
      const [user] = await this.database.db
        .select()
        .from(users)
        .where(and(eq(users.id, id), eq(users.isDeleted, false)))
        .limit(1);
      return user;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'user.findById');
    }
  }

  /** The user without the password hash, plus the names of their groups. */
  @Cacheable(AUTH_USER_CACHE_NAMESPACE, AUTH_USER_CACHE_TTL_MS)
  async findAuthUserById(id: string): Promise<AuthUser | undefined> {
    const user = await this.findById(id);
    if (!user) {
      return undefined;
    }
    return {
      ...toPublicUser(user),
      groups: await this.getGroupNames(id),
      hasPassword: Boolean(user.passwordHash),
    };
  }

  async getAuthUserOrFail(id: string): Promise<AuthUser> {
    const user = await this.findAuthUserById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async create(input: NewUser): Promise<User> {
    try {
      const [user] = await this.database.db.insert(users).values(input).returning();
      if (!user) {
        throw new Error('Failed to create user');
      }
      return user;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already registered');
      }
      return handleDatabaseError(error, this.logger, 'user.create');
    }
  }

  /** Marks the email as verified (once) and activates accounts that were waiting for it. */
  @CacheEvict(AUTH_USER_CACHE_NAMESPACE, { argsIndexes: [0] })
  async markEmailVerified(userId: string): Promise<void> {
    try {
      await this.database.db
        .update(users)
        .set({ emailVerifiedAt: new Date() })
        .where(
          and(eq(users.id, userId), eq(users.isDeleted, false), isNull(users.emailVerifiedAt)),
        );
      await this.database.db
        .update(users)
        .set({ status: 'ACTIVE' })
        .where(and(eq(users.id, userId), eq(users.isDeleted, false), eq(users.status, 'PENDING')));
    } catch (error) {
      handleDatabaseError(error, this.logger, 'user.markEmailVerified');
    }
  }

  @CacheEvict(AUTH_USER_CACHE_NAMESPACE, { argsIndexes: [0] })
  async setPassword(userId: string, passwordHash: string): Promise<void> {
    try {
      await this.database.db
        .update(users)
        .set({ passwordHash, tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, userId));
    } catch (error) {
      handleDatabaseError(error, this.logger, 'user.setPassword');
    }
  }

  @CacheEvict(AUTH_USER_CACHE_NAMESPACE, { argsIndexes: [0] })
  async claimGuest(userId: string, email: string): Promise<User | undefined> {
    try {
      const [claimed] = await this.database.db
        .update(users)
        .set({
          email,
          kind: 'MEMBER',
          emailVerifiedAt: new Date(),
          claimedAt: new Date(),
          tokenVersion: sql`${users.tokenVersion} + 1`,
        })
        .where(and(eq(users.id, userId), eq(users.kind, 'GUEST'), eq(users.isDeleted, false)))
        .returning();
      return claimed;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already registered');
      }
      return handleDatabaseError(error, this.logger, 'user.claimGuest');
    }
  }

  @CacheEvict(AUTH_USER_CACHE_NAMESPACE, { argsIndexes: [0] })
  async setInitialPassword(userId: string, passwordHash: string): Promise<boolean> {
    try {
      const updated = await this.database.db
        .update(users)
        .set({ passwordHash })
        .where(and(eq(users.id, userId), eq(users.isDeleted, false), isNull(users.passwordHash)))
        .returning({ id: users.id });
      return updated.length > 0;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'user.setInitialPassword');
    }
  }

  @CacheEvict(AUTH_USER_CACHE_NAMESPACE, { argsIndexes: [0] })
  async recordLogin(userId: string): Promise<void> {
    try {
      await this.database.db
        .update(users)
        .set({ lastLoginAt: new Date() })
        .where(eq(users.id, userId));
    } catch (error) {
      handleDatabaseError(error, this.logger, 'user.recordLogin');
    }
  }

  async list({ limit, offset, query }: ListUsersQuery) {
    try {
      const items = await this.database.db
        .select()
        .from(users)
        .where(
          and(
            eq(users.isDeleted, false),
            query ? ilike(users.email, `${escapeLike(query)}%`) : undefined,
          ),
        )
        .orderBy(desc(users.createdAt))
        .limit(limit)
        .offset(offset);
      return { items: items.map(toPublicUser), limit, offset };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'user.list');
    }
  }

  @CacheEvict(AUTH_USER_CACHE_NAMESPACE, { argsIndexes: [0] })
  async addToGroup(userId: string, groupId: string): Promise<void> {
    await this.getAuthUserOrFail(userId);
    try {
      const [group] = await this.database.db
        .select({ id: groups.id })
        .from(groups)
        .where(eq(groups.id, groupId))
        .limit(1);
      if (!group) {
        throw new NotFoundException('Group not found');
      }
      await this.database.db.insert(userGroups).values({ userId, groupId }).onConflictDoNothing();
    } catch (error) {
      handleDatabaseError(error, this.logger, 'user.addToGroup');
    }
  }

  @CacheEvict(AUTH_USER_CACHE_NAMESPACE, { argsIndexes: [0] })
  async removeFromGroup(userId: string, groupId: string): Promise<void> {
    try {
      await this.database.db
        .delete(userGroups)
        .where(and(eq(userGroups.userId, userId), eq(userGroups.groupId, groupId)));
    } catch (error) {
      handleDatabaseError(error, this.logger, 'user.removeFromGroup');
    }
  }

  private async getGroupNames(userId: string): Promise<string[]> {
    try {
      const rows = await this.database.db
        .select({ name: groups.name })
        .from(userGroups)
        .innerJoin(groups, eq(userGroups.groupId, groups.id))
        .where(eq(userGroups.userId, userId))
        .orderBy(asc(groups.name));
      return rows.map((row) => row.name);
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'user.getGroupNames');
    }
  }
}
