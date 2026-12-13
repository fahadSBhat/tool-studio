import { BullBoardModule } from '@bull-board/nestjs';
import { FastifyAdapter } from '@bull-board/fastify';
import { BullModule } from '@nestjs/bullmq';
import { Injectable, Module } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApplicationConfig, HttpAdapterHost } from '@nestjs/core';
import type { FastifyInstance } from 'fastify';
import type { Envs } from '../config/config';
import { BULL_BOARD_ROUTE } from './bullmq.constants';
import { createBasicAuthMiddleware, isUnderPath } from './bullmq.utility';

/**
 * Puts basic auth in front of every Bull Board URL. Bull Board's own Nest middleware only matches
 * the exact base path, so its JSON API under `/<prefix>/bullmq/api/...` would stay open without
 * this hook. Does nothing in the worker and cron processes (they have no HTTP server).
 */
@Injectable()
class BullBoardAuth implements OnModuleInit {
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly applicationConfig: ApplicationConfig,
    private readonly config: ConfigService<Envs, true>,
  ) {}

  onModuleInit(): void {
    const httpAdapter = this.httpAdapterHost.httpAdapter;
    if (!httpAdapter) {
      return;
    }
    const prefix = this.applicationConfig.getGlobalPrefix();
    const basePath = `${prefix ? `/${prefix}` : ''}${BULL_BOARD_ROUTE}`;
    const authenticate = createBasicAuthMiddleware(this.config.get('bullBoard', { infer: true }));

    httpAdapter.getInstance<FastifyInstance>().addHook('onRequest', (request, reply, done) => {
      if (isUnderPath(request.url, basePath)) {
        authenticate(request.raw, reply.raw, done);
      } else {
        done();
      }
    });
  }
}

/**
 * BullMQ connection plus the Bull Board UI (served at `/api/bullmq` because of the global prefix).
 * Queues register themselves with `BullModule.registerQueue` and `BullBoardModule.forFeature`.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Envs, true>) => {
        const { host, port, username, password, prefix } = config.get('redis', { infer: true });
        return {
          connection: { host, port, username, password },
          prefix: `${prefix}bull`,
        };
      },
    }),
    BullBoardModule.forRoot({ route: BULL_BOARD_ROUTE, adapter: FastifyAdapter }),
  ],
  providers: [BullBoardAuth],
})
export class BullMqModule {}
