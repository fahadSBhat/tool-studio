import { Injectable } from '@nestjs/common';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import type { Observable } from 'rxjs';

const THROTTLER_NAMES = ['short', 'medium', 'long'] as const;
const RATE_LIMIT_HEADERS = ['limit', 'remaining', 'reset'] as const;

/** Every `x-ratelimit-*` header the throttler can set for our named throttlers. */
export const RATE_LIMIT_HEADER_NAMES: readonly string[] = [
  ...RATE_LIMIT_HEADERS.map((kind) => `x-ratelimit-${kind}`),
  ...THROTTLER_NAMES.flatMap((name) =>
    RATE_LIMIT_HEADERS.map((kind) => `x-ratelimit-${kind}-${name}`),
  ),
];

/**
 * Strips the throttler's `x-ratelimit-*` headers from every response that reaches a handler.
 * The throttler guard sets them before interceptors run, so removing them up front also covers
 * error responses. (A 429 is rejected by the guard itself and keeps its `Retry-After` header.)
 */
@Injectable()
export class RemoveHeadersInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const reply = context.switchToHttp().getResponse<FastifyReply>();
    for (const header of RATE_LIMIT_HEADER_NAMES) {
      reply.removeHeader(header);
    }
    return next.handle();
  }
}
