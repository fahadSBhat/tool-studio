import { BadRequestException } from '@nestjs/common';
import type { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

type ValidationPipeOptions = {
  /** Include per-field issues in the response. Defaults to `false` in production. */
  exposeIssues?: boolean;
};

/**
 * Validates a request part with a Zod schema and returns the parsed (and transformed) value.
 *
 * @example
 * `@Body(new ZodValidationPipe(LoginSchema)) body: LoginDto`
 */
export class ZodValidationPipe<TSchema extends z.ZodType> implements PipeTransform<
  unknown,
  z.output<TSchema>
> {
  private readonly exposeIssues: boolean;

  constructor(
    private readonly schema: TSchema,
    options: ValidationPipeOptions = {},
  ) {
    this.exposeIssues = options.exposeIssues ?? process.env.NODE_ENV !== 'production';
  }

  transform(value: unknown): z.output<TSchema> {
    const result = this.schema.safeParse(value);
    if (result.success) {
      return result.data;
    }
    throw new BadRequestException({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation failed',
      ...(this.exposeIssues
        ? {
            issues: result.error.issues.map((issue) => ({
              path: issue.path.join('.'),
              message: issue.message,
            })),
          }
        : {}),
    });
  }
}
