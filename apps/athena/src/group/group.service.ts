import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { asc, eq, ilike } from 'drizzle-orm';
import { CacheEvict, Cacheable } from '../cache/cache.decorators';
import { DatabaseService } from '../database/database.service';
import { handleDatabaseError, isForeignKeyViolation, isUniqueViolation } from '../exceptions';
import type { PaginationQuery } from '../utilities/schemas';
import { escapeLike } from '../utilities/sql';
import { GROUPS_CACHE_NAMESPACE, GROUPS_CACHE_TTL_MS } from './group.constants';
import type { CreateGroupDto, UpdateGroupDto } from './group.dto';
import { groups } from './group.entity';

@Injectable()
export class GroupService {
  private readonly logger = new Logger(GroupService.name);

  constructor(private readonly database: DatabaseService) {}

  @Cacheable(GROUPS_CACHE_NAMESPACE, GROUPS_CACHE_TTL_MS)
  async list({ limit, offset, query }: PaginationQuery) {
    try {
      const items = await this.database.db
        .select()
        .from(groups)
        .where(query ? ilike(groups.name, `${escapeLike(query)}%`) : undefined)
        .orderBy(asc(groups.name))
        .limit(limit)
        .offset(offset);
      return { items, limit, offset };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'group.list');
    }
  }

  async findById(id: string) {
    try {
      const [group] = await this.database.db
        .select()
        .from(groups)
        .where(eq(groups.id, id))
        .limit(1);
      if (!group) {
        throw new NotFoundException('Group not found');
      }
      return group;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'group.findById');
    }
  }

  @CacheEvict(GROUPS_CACHE_NAMESPACE)
  async create(dto: CreateGroupDto) {
    try {
      const [group] = await this.database.db.insert(groups).values(dto).returning();
      return group;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BadRequestException('A group with this name already exists');
      }
      return handleDatabaseError(error, this.logger, 'group.create');
    }
  }

  @CacheEvict(GROUPS_CACHE_NAMESPACE)
  async update(id: string, dto: UpdateGroupDto) {
    try {
      const [group] = await this.database.db
        .update(groups)
        .set(dto)
        .where(eq(groups.id, id))
        .returning();
      if (!group) {
        throw new NotFoundException('Group not found');
      }
      return group;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BadRequestException('A group with this name already exists');
      }
      return handleDatabaseError(error, this.logger, 'group.update');
    }
  }

  @CacheEvict(GROUPS_CACHE_NAMESPACE)
  async remove(id: string): Promise<void> {
    try {
      const deleted = await this.database.db
        .delete(groups)
        .where(eq(groups.id, id))
        .returning({ id: groups.id });
      if (deleted.length === 0) {
        throw new NotFoundException('Group not found');
      }
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new BadRequestException('Remove the group from its members before deleting it');
      }
      handleDatabaseError(error, this.logger, 'group.remove');
    }
  }
}
