import { describe, expect, it } from 'vitest';

import { getErrorMessage } from '../error-message';

describe('getErrorMessage', () => {
  it('uses the message the API sent', () => {
    expect(
      getErrorMessage(400, {
        message: 'This link is invalid or has expired',
        error: 'Bad Request',
        statusCode: 400,
      }),
    ).toBe('This link is invalid or has expired');
  });

  it('lists each validation issue with its field', () => {
    expect(
      getErrorMessage(400, {
        message: 'Validation failed',
        issues: [
          { path: 'password', message: 'Use at least 10 characters' },
          { path: 'email', message: 'Invalid email address' },
        ],
      }),
    ).toBe('password: Use at least 10 characters. email: Invalid email address');
  });

  it('shows an issue without a field as plain text', () => {
    expect(getErrorMessage(400, { issues: [{ path: '', message: 'Body is required' }] })).toBe(
      'Body is required',
    );
  });

  it('joins a message array', () => {
    expect(getErrorMessage(400, { message: ['First problem', 'Second problem'] })).toBe(
      'First problem. Second problem',
    );
  });

  it('falls back to a plain sentence for the status when there is no message', () => {
    expect(getErrorMessage(429, {})).toBe('Too many attempts. Wait a moment and try again.');
    expect(getErrorMessage(403, undefined)).toBe('You do not have permission to do this.');
    expect(getErrorMessage(404, null)).toBe('We could not find what you asked for.');
  });

  it('never leaks the status code for server errors', () => {
    const message = getErrorMessage(503, '<html>Bad gateway</html>');

    expect(message).toBe('Something went wrong on our side. Try again in a moment.');
    expect(message).not.toMatch(/\d{3}/);
  });

  it('ignores empty and non-text messages', () => {
    expect(getErrorMessage(400, { message: '   ' })).toBe(
      'The request was not valid. Check what you entered and try again.',
    );
    expect(getErrorMessage(418, { message: 42 })).toBe('Something went wrong. Try again.');
  });
});
