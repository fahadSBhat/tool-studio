import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { wasExceptionLogged } from './exceptions';

const INTERNAL_ERROR_BODY = {
  statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
  message: 'Something went wrong. Try again later.',
  error: 'Internal Server Error',
};

type TracedRequest = FastifyRequest & { user?: { id?: string } };

export function resolveStatus(exception: unknown): number {
  return exception instanceof HttpException
    ? exception.getStatus()
    : HttpStatus.INTERNAL_SERVER_ERROR;
}

export function resolveBody(exception: unknown): string | object {
  return exception instanceof HttpException ? exception.getResponse() : INTERNAL_ERROR_BODY;
}

export function describeException(exception: unknown): string {
  return exception instanceof Error ? exception.message : String(exception);
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      throw exception;
    }
    const http = host.switchToHttp();
    const request = http.getRequest<TracedRequest>();
    const reply = http.getResponse<FastifyReply>();
    const status = resolveStatus(exception);

    this.log(exception, status, request);
    void reply.status(status).send(resolveBody(exception));
  }

  private log(exception: unknown, status: number, request: TracedRequest): void {
    const fields = {
      requestId: (request.raw as { id?: unknown }).id ?? request.id,
      userId: request.user?.id ?? 'anonymous',
      method: request.method,
      url: request.url,
      statusCode: status,
    };
    const message = `${request.method} ${request.url} failed with ${status}: ${describeException(exception)}`;

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      if (!wasExceptionLogged(exception)) {
        this.logger.error({ ...fields, err: exception }, message);
      }
      return;
    }
    this.logger.warn(fields, message);
  }
}
