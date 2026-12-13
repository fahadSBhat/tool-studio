import { NestFactory } from '@nestjs/core';
import { setupCommonBootstrapping } from './app.common';
import { CronModule } from './app.cron.module';

export async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(CronModule, { bufferLogs: true });
  setupCommonBootstrapping(app);
}
