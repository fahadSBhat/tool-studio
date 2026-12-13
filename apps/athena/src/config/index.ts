import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { getEnvs } from './config';
import { ENV_FILES } from './load-env';
import { EnvValidationError, envSchema, parseEnv } from './env';

export { getEnvs } from './config';
export type { Envs } from './config';

/**
 * Global config module. `validate` runs when this file is first imported, so a missing or
 * malformed variable stops the process before anything connects to a database or Redis.
 */
export const ConfigModule = NestConfigModule.forRoot({
  isGlobal: true,
  envFilePath: [...ENV_FILES],
  load: [getEnvs],
  validate: (raw) => {
    try {
      parseEnv(envSchema, raw);
    } catch (error) {
      if (error instanceof EnvValidationError) {
        // Fail fast with a readable message instead of a stack trace.
        process.stderr.write(`\n${error.message}\n\n`);
        process.exit(1);
      }
      throw error;
    }
    return raw;
  },
});
