import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { asc, eq, ilike, inArray } from 'drizzle-orm';
import { CacheEvict, Cacheable } from '../cache/cache.decorators';
import { DatabaseService } from '../database/database.service';
import { handleDatabaseError, isUniqueViolation } from '../exceptions';
import type { PaginationQuery } from '../utilities/schemas';
import { escapeLike } from '../utilities/sql';
import {
  INFRA_SETTINGS_CACHE_NAMESPACE,
  INFRA_SETTINGS_CACHE_TTL_MS,
} from './infra-settings.constants';
import type { CreateInfraSettingDto, UpdateInfraSettingDto } from './infra-settings.dto';
import { infraSettings } from './infra-settings.entity';

@Injectable()
export class InfraSettingsService {
  private readonly logger = new Logger(InfraSettingsService.name);

  constructor(private readonly database: DatabaseService) {}

  @Cacheable(INFRA_SETTINGS_CACHE_NAMESPACE, INFRA_SETTINGS_CACHE_TTL_MS)
  async getPublic(): Promise<Record<string, unknown>> {
    try {
      const rows = await this.database.db
        .select({ key: infraSettings.key, value: infraSettings.value })
        .from(infraSettings)
        .where(eq(infraSettings.isPublic, true));
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'infraSettings.getPublic');
    }
  }

  @Cacheable(INFRA_SETTINGS_CACHE_NAMESPACE, INFRA_SETTINGS_CACHE_TTL_MS)
  async findValuesByKeys(keys: string[]): Promise<Record<string, unknown>> {
    try {
      const rows = await this.database.db
        .select({ key: infraSettings.key, value: infraSettings.value })
        .from(infraSettings)
        .where(inArray(infraSettings.key, keys));
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'infraSettings.findValuesByKeys');
    }
  }

  async list({ limit, offset, query }: PaginationQuery) {
    try {
      const items = await this.database.db
        .select()
        .from(infraSettings)
        .where(query ? ilike(infraSettings.key, `${escapeLike(query)}%`) : undefined)
        .orderBy(asc(infraSettings.key))
        .limit(limit)
        .offset(offset);
      return { items, limit, offset };
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'infraSettings.list');
    }
  }

  async findById(id: string) {
    try {
      const [setting] = await this.database.db
        .select()
        .from(infraSettings)
        .where(eq(infraSettings.id, id))
        .limit(1);
      if (!setting) {
        throw new NotFoundException('Setting not found');
      }
      return setting;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'infraSettings.findById');
    }
  }

  @CacheEvict(INFRA_SETTINGS_CACHE_NAMESPACE)
  async create(dto: CreateInfraSettingDto, userId: string) {
    try {
      const [setting] = await this.database.db
        .insert(infraSettings)
        .values({ ...dto, createdById: userId, updatedById: userId })
        .returning();
      return setting;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BadRequestException('A setting with this key already exists');
      }
      return handleDatabaseError(error, this.logger, 'infraSettings.create');
    }
  }

  @CacheEvict(INFRA_SETTINGS_CACHE_NAMESPACE)
  async update(id: string, dto: UpdateInfraSettingDto, userId: string) {
    try {
      const [setting] = await this.database.db
        .update(infraSettings)
        .set({ ...dto, updatedById: userId })
        .where(eq(infraSettings.id, id))
        .returning();
      if (!setting) {
        throw new NotFoundException('Setting not found');
      }
      return setting;
    } catch (error) {
      return handleDatabaseError(error, this.logger, 'infraSettings.update');
    }
  }

  @CacheEvict(INFRA_SETTINGS_CACHE_NAMESPACE)
  async remove(id: string): Promise<void> {
    try {
      const deleted = await this.database.db
        .delete(infraSettings)
        .where(eq(infraSettings.id, id))
        .returning({ id: infraSettings.id });
      if (deleted.length === 0) {
        throw new NotFoundException('Setting not found');
      }
    } catch (error) {
      handleDatabaseError(error, this.logger, 'infraSettings.remove');
    }
  }
}
