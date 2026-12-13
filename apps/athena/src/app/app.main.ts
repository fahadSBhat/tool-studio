import fastifyCookie from '@fastify/cookie';
import fastifyCsrf from '@fastify/csrf-protection';
import helmet from '@fastify/helmet';
import { VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { getEnvs } from '../config';
import { RemoveHeadersInterceptor } from '../interceptors';
import { LoggerErrorInterceptor } from '../logger';
import { AppModule } from './app.module';
import { setupCommonBootstrapping } from './app.common';

export async function bootstrap(): Promise<void> {
  const envs = getEnvs();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: envs.trustProxy }),
    { bufferLogs: true, rawBody: true },
  );

  setupCommonBootstrapping(app);
  app.useGlobalInterceptors(new LoggerErrorInterceptor(), new RemoveHeadersInterceptor());

  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableCors({
    origin: envs.cors.origins,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  await app.register(fastifyCookie, { secret: envs.auth.cookieSecret });
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(fastifyCsrf, {
    cookieKey: '_csrf',
    cookieOpts: {
      signed: true,
      httpOnly: true,
      sameSite: envs.auth.cookieSameSite,
      secure: envs.isProduction,
    },
  });

  await app.listen(envs.port, '0.0.0.0');
}
