import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import type { Pool } from 'pg';
import type { Envs } from '../config/config';
import { createDatabase } from './database';
import type { Database } from './database';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;
  readonly db: Database;

  constructor(config: ConfigService<Envs, true>) {
    const { pool, db } = createDatabase({
      ...config.get('database', { infer: true }),
      logQueries: config.get('nodeEnv', { infer: true }) === 'development',
    });
    this.pool = pool;
    this.db = db;
    this.pool.on('error', (error: Error) => {
      this.logger.error(`Idle database client error: ${error.message}`);
    });
  }

  async ping(): Promise<boolean> {
    await this.db.execute(sql`select 1`);
    return true;
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
