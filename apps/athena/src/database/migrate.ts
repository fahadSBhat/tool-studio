import { resolve } from 'node:path';
import { Logger } from '@nestjs/common';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getDatabaseEnvs } from '../config/config';
import { createDatabase } from './database';

const REQUIRED_EXTENSIONS = ['pg_trgm'] as const;

const logger = new Logger('Migrate');

async function main(): Promise<void> {
  const { pool, db } = createDatabase(getDatabaseEnvs());
  try {
    for (const extension of REQUIRED_EXTENSIONS) {
      await pool.query(`CREATE EXTENSION IF NOT EXISTS ${extension}`);
    }
    await migrate(db, { migrationsFolder: resolve(__dirname, '../../drizzle') });
    logger.log('Migrations applied');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
  process.exit(1);
});
