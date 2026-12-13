import {
  BadRequestException,
  HttpException,
  InternalServerErrorException,
  type Logger,
} from '@nestjs/common';
import {
  FOREIGN_KEY_VIOLATION,
  RESTRICT_VIOLATION,
  UNIQUE_VIOLATION,
} from '../constants/db-errors';

/** The fields of a `pg` DatabaseError that the services care about. */
export interface DBError {
  code: string;
  message: string;
  detail?: string;
  table?: string;
  constraint?: string;
}

function isDBError(value: unknown): value is DBError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    typeof value.code === 'string' &&
    value.code.length === 5
  );
}

/**
 * Finds the PostgreSQL error behind a failed query. Drizzle wraps driver errors in a
 * `DrizzleQueryError` and keeps the original in `cause`, so we walk the cause chain.
 */
export function extractDBError(error: unknown): DBError | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (isDBError(current)) {
      return current;
    }
    current = typeof current === 'object' && 'cause' in current ? current.cause : undefined;
  }
  return undefined;
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const dbError = extractDBError(error);
  return dbError?.code === UNIQUE_VIOLATION && (!constraint || dbError.constraint === constraint);
}

/** A foreign key stopped the query: a missing parent on insert, or children left on delete. */
export function isForeignKeyViolation(error: unknown): boolean {
  const code = extractDBError(error)?.code;
  return code === FOREIGN_KEY_VIOLATION || code === RESTRICT_VIOLATION;
}

export function handleDatabaseError(error: unknown, logger: Logger, operation: string): never {
  if (error instanceof HttpException) {
    throw error;
  }
  if (isUniqueViolation(error)) {
    throw new BadRequestException('A record with these details already exists');
  }
  if (isForeignKeyViolation(error)) {
    throw new BadRequestException('A related record is missing or still in use');
  }
  logger.error(
    `${operation} failed: ${error instanceof Error ? error.message : String(error)}`,
    error instanceof Error ? error.stack : undefined,
  );
  const exception = new InternalServerErrorException('Something went wrong. Try again later.', {
    cause: error,
  });
  loggedExceptions.add(exception);
  throw exception;
}

const loggedExceptions = new WeakSet<object>();

export function wasExceptionLogged(exception: unknown): boolean {
  return typeof exception === 'object' && exception !== null && loggedExceptions.has(exception);
}
