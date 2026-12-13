import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { createBasicAuthMiddleware } from '../bullmq.utility';

function run(credentials: { user?: string; password?: string }, authorization?: string) {
  const req = { headers: { authorization } } as IncomingMessage;
  const res = {
    statusCode: 200,
    setHeader: vi.fn(),
    end: vi.fn(),
  };
  const next = vi.fn();
  createBasicAuthMiddleware(credentials)(req, res as unknown as ServerResponse, next);
  return { res, next };
}

const basic = (user: string, password: string) =>
  `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

describe('createBasicAuthMiddleware', () => {
  const credentials = { user: 'ops', password: 'a-long-bull-board-password' };

  it('answers 404 while no credentials are configured', () => {
    const { res, next } = run({}, basic('ops', 'x'));

    expect(res.statusCode).toBe(404);
    expect(next).not.toHaveBeenCalled();
  });

  it('answers 401 with a challenge when the header is missing or wrong', () => {
    for (const header of [
      undefined,
      'Bearer abc',
      basic('ops', 'wrong'),
      basic('nope', credentials.password),
    ]) {
      const { res, next } = run(credentials, header);

      expect(res.statusCode).toBe(401);
      expect(res.setHeader).toHaveBeenCalledWith(
        'WWW-Authenticate',
        expect.stringContaining('Basic'),
      );
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('calls next() for the right credentials, including passwords with colons', () => {
    expect(run(credentials, basic('ops', credentials.password)).next).toHaveBeenCalledOnce();

    const withColon = { user: 'ops', password: 'pass:with:colons-123' };
    expect(run(withColon, basic('ops', withColon.password)).next).toHaveBeenCalledOnce();
  });
});
