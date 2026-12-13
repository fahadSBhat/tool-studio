import { Logger } from '@nestjs/common';
import { bootstrap } from './app/app.worker.main';

bootstrap().catch((error: unknown) => {
  new Logger('Bootstrap').error(
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exit(1);
});
