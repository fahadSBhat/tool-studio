import { NestFactory } from '@nestjs/core';
import { setupCommonBootstrapping } from './app.common';
import { WorkerModule } from './app.worker.module';

export async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
  setupCommonBootstrapping(app);
}
