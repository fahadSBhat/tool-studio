import { drizzle } from 'drizzle-orm/node-postgres';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as authEntity from '../auth/auth.entity';
import * as groupEntity from '../group/group.entity';
import * as infraSettingsEntity from '../infra-settings/infra-settings.entity';
import * as toolEntity from '../tool/tool.entity';
import * as userEntity from '../user/user.entity';

export const schema = {
  ...toolEntity,
  ...userEntity,
  ...groupEntity,
  ...authEntity,
  ...infraSettingsEntity,
};

export type Database = NodePgDatabase<typeof schema>;

export type DatabaseConnectionOptions = {
  host: string;
  port: number;
  user: string;
  password: string;
  name: string;
  ssl: boolean;
  poolMax: number;
};

export function createDatabase(options: DatabaseConnectionOptions & { logQueries?: boolean }) {
  const pool = new Pool({
    host: options.host,
    port: options.port,
    user: options.user,
    password: options.password,
    database: options.name,
    ssl: options.ssl,
    max: options.poolMax,
  });
  const db: Database = drizzle({ client: pool, schema, logger: options.logQueries ?? false });
  return { pool, db };
}
