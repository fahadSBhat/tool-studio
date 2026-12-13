import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
  type Logger,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  FOREIGN_KEY_VIOLATION,
  RESTRICT_VIOLATION,
  UNIQUE_VIOLATION,
} from '../../constants/db-errors';
import {
  extractDBError,
  handleDatabaseError,
  isForeignKeyViolation,
  isUniqueViolation,
} from '../exceptions';

/** Drizzle wraps the driver error: the message is the SQL, the original error is `cause`. */
function wrapped(code: string, constraint?: string) {
  const original = Object.assign(new Error('duplicate key value'), { code, constraint });
  return new Error('Failed query: insert into ...', { cause: original });
}

describe('database error helpers', () => {
  it('finds the PostgreSQL error inside the cause chain', () => {
    expect(extractDBError(wrapped(UNIQUE_VIOLATION))?.code).toBe(UNIQUE_VIOLATION);
  });

  it('returns undefined for unrelated errors', () => {
    expect(extractDBError(new Error('boom'))).toBeUndefined();
    expect(extractDBError('nope')).toBeUndefined();
  });

  it('detects unique violations, optionally for one constraint', () => {
    const error = wrapped(UNIQUE_VIOLATION, 'users_email_unique');

    expect(isUniqueViolation(error)).toBe(true);
    expect(isUniqueViolation(error, 'users_email_unique')).toBe(true);
    expect(isUniqueViolation(error, 'other_constraint')).toBe(false);
  });

  it('detects foreign key violations, including ON DELETE RESTRICT', () => {
    expect(isForeignKeyViolation(wrapped(FOREIGN_KEY_VIOLATION))).toBe(true);
    expect(isForeignKeyViolation(wrapped(RESTRICT_VIOLATION))).toBe(true);
    expect(isForeignKeyViolation(wrapped(UNIQUE_VIOLATION))).toBe(false);
  });
});

describe('handleDatabaseError', () => {
  const logger = { error: vi.fn() } as unknown as Logger;

  it('rethrows HTTP exceptions untouched and does not log them', () => {
    const original = new NotFoundException('Group not found');

    expect(() => handleDatabaseError(original, logger, 'group.findById')).toThrow(original);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('turns unique and foreign key violations into bad requests', () => {
    expect(() => handleDatabaseError(wrapped(UNIQUE_VIOLATION), logger, 'group.create')).toThrow(
      BadRequestException,
    );
    expect(() =>
      handleDatabaseError(wrapped(FOREIGN_KEY_VIOLATION), logger, 'group.remove'),
    ).toThrow(BadRequestException);
  });

  it('logs unexpected failures and hides the details from the client', () => {
    const failure = new Error('connection reset');

    expect(() => handleDatabaseError(failure, logger, 'user.list')).toThrow(
      InternalServerErrorException,
    );
    expect(() => handleDatabaseError(failure, logger, 'user.list')).toThrow(
      'Something went wrong. Try again later.',
    );
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('user.list failed: connection reset'),
      expect.any(String),
    );
  });
});
