import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from '../health.controller';
import { HealthService } from '../health.service';

async function createApp(getStatus: HealthService['getStatus']) {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: HealthService, useValue: { getStatus } }],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

describe('HealthController', () => {
  let app: NestFastifyApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('returns 200 when the database and Redis are reachable', async () => {
    app = await createApp(vi.fn().mockResolvedValue({ status: 'ok', db: true, redis: true }));

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', db: true, redis: true });
  });

  it('returns 503 with the failing checks when a dependency is down', async () => {
    app = await createApp(vi.fn().mockResolvedValue({ status: 'error', db: true, redis: false }));

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ status: 'error', db: true, redis: false });
  });
});
