import { defineConfig } from 'drizzle-kit';
import { getDatabaseEnvs } from './src/config/config';

const database = getDatabaseEnvs();

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/**/*.entity.ts',
  out: './drizzle',
  dbCredentials: {
    host: database.host,
    port: database.port,
    user: database.user,
    password: database.password,
    database: database.name,
    ssl: database.ssl,
  },
});
