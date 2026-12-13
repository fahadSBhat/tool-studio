import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation';

const schema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  age: z.coerce.number().int().min(18),
});

function getResponse(action: () => unknown): Record<string, unknown> {
  try {
    action();
  } catch (error) {
    if (error instanceof BadRequestException) {
      return error.getResponse() as Record<string, unknown>;
    }
    throw error;
  }
  throw new Error('Expected the pipe to throw');
}

describe('ZodValidationPipe', () => {
  it('returns the parsed and transformed value', () => {
    const pipe = new ZodValidationPipe(schema);

    expect(pipe.transform({ email: '  Jane@Example.com ', age: '21' })).toEqual({
      email: 'jane@example.com',
      age: 21,
    });
  });

  it('throws a 400 with the failing fields when issues are exposed', () => {
    const pipe = new ZodValidationPipe(schema, { exposeIssues: true });

    const response = getResponse(() => pipe.transform({ email: 'nope', age: 3, extra: true }));

    expect(response.message).toBe('Validation failed');
    expect(response.statusCode).toBe(400);
    const issues = response.issues as Array<{ path: string; message: string }>;
    expect(issues.map((issue) => issue.path)).toEqual(expect.arrayContaining(['email', 'age']));
  });

  it('hides the details when issues are not exposed', () => {
    const pipe = new ZodValidationPipe(schema, { exposeIssues: false });

    const response = getResponse(() => pipe.transform({ email: 'nope' }));

    expect(response).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation failed',
    });
  });
});
