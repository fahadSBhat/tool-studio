import { BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from '../all-exceptions.filter';
import { handleDatabaseError } from '../exceptions';

function hostFor(request: object) {
  const reply = { status: vi.fn().mockReturnThis(), send: vi.fn() };
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => reply }),
  } as unknown as ArgumentsHost;
  return { host, reply };
}

const request = {
  method: 'GET',
  url: '/api/v1/groups',
  id: 'req-1',
  raw: { id: 'abc-123' },
  user: { id: 'user-1' },
};

describe('AllExceptionsFilter', () => {
  const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

  beforeEach(() => {
    error.mockClear();
    warn.mockClear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('logs a client error as a warning and keeps the original body', () => {
    const { host, reply } = hostFor(request);
    const exception = new BadRequestException('Bad input');

    new AllExceptionsFilter().catch(exception, host);

    expect(reply.status).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(exception.getResponse());
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'abc-123', userId: 'user-1', statusCode: 400 }),
      expect.stringContaining('GET /api/v1/groups failed with 400'),
    );
    expect(error).not.toHaveBeenCalled();
  });

  it('logs an unexpected error with its stack and hides the details', () => {
    const { host, reply } = hostFor({ ...request, user: undefined });
    const exception = new Error('null pointer');

    new AllExceptionsFilter().catch(exception, host);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Something went wrong. Try again later.' }),
    );
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'anonymous', err: exception, statusCode: 500 }),
      expect.stringContaining('null pointer'),
    );
  });

  it('does not log a database failure a second time', () => {
    const { host, reply } = hostFor(request);
    const logger = { error: vi.fn() } as unknown as Logger;
    let exception: unknown;
    try {
      handleDatabaseError(new Error('connection reset'), logger, 'user.list');
    } catch (caught) {
      exception = caught;
    }

    new AllExceptionsFilter().catch(exception, host);

    expect(exception).toBeInstanceOf(InternalServerErrorException);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(reply.status).toHaveBeenCalledWith(500);
  });
});
