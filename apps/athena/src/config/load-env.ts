import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Env files in priority order. A variable that is already set is never overridden. */
export const ENV_FILES = ['.env.local', '.env'] as const;

let loaded = false;

/**
 * Loads `.env.local` and `.env` from the working directory into `process.env`.
 * Safe to call more than once. Used by the scripts, drizzle-kit and `getEnvs()`,
 * so they behave the same whether or not Nest's ConfigModule has run yet.
 */
export function loadEnvFiles(cwd: string = process.cwd()): void {
  if (loaded) {
    return;
  }
  loaded = true;
  for (const file of ENV_FILES) {
    const path = resolve(cwd, file);
    if (existsSync(path)) {
      process.loadEnvFile(path);
    }
  }
}
