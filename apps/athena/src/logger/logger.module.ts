import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { LoggerModule as NestLoggerModule } from 'nestjs-pino';
import type { Envs } from '../config/config';
import { filterHeaders, logLevelForResponse, resolveLogUserId } from './logger.utility';

export const LoggerModule = NestLoggerModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService<Envs, true>) => {
    const isProduction = config.get('isProduction', { infer: true });
    const level = config.get('logLevel', { infer: true });
    const { accessTokenCookieName } = config.get('auth', { infer: true });

    return {
      pinoHttp: {
        level: config.get('nodeEnv', { infer: true }) === 'test' ? 'silent' : level,
        genReqId: (req) => {
          const header = req.headers['x-request-id'];
          return (Array.isArray(header) ? header[0] : header) ?? randomUUID();
        },
        customProps: (req) => ({ userId: resolveLogUserId(req, accessTokenCookieName) }),
        customLogLevel: (req, res, error) =>
          logLevelForResponse(res.statusCode, req.method, req.url, error),
        serializers: {
          req: (req: {
            id: string;
            method: string;
            url: string;
            remoteAddress?: string;
            headers: Record<string, unknown>;
          }) => ({
            id: req.id,
            method: req.method,
            url: req.url,
            remoteAddress: req.remoteAddress,
            headers: filterHeaders(req.headers),
          }),
          res: (res: { statusCode: number; headers?: Record<string, unknown> }) => ({
            statusCode: res.statusCode,
            headers: filterHeaders(res.headers),
          }),
        },
        redact: {
          paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          censor: '[redacted]',
        },
        ...(isProduction
          ? {}
          : { transport: { target: 'pino-pretty', options: { singleLine: true } } }),
      },
    };
  },
});
