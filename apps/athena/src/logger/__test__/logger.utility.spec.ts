import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import {
  decodeTokenSubject,
  filterHeaders,
  logLevelForResponse,
  readCookie,
  resolveLogUserId,
} from '../logger.utility';

function tokenFor(payload: object): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256' })}.${encode(payload)}.signature`;
}

function requestWith(headers: Record<string, string>): IncomingMessage {
  return { headers } as IncomingMessage;
}

describe('filterHeaders', () => {
  it('drops noisy and secret headers and keeps the useful ones', () => {
    const filtered = filterHeaders({
      'user-agent': 'vitest',
      'content-type': 'application/json',
      'X-Frame-Options': 'SAMEORIGIN',
      'access-control-allow-origin': '*',
      cookie: 'a=b',
      authorization: 'Bearer x',
    });

    expect(filtered).toEqual({ 'user-agent': 'vitest', 'content-type': 'application/json' });
  });

  it('handles missing headers', () => {
    expect(filterHeaders(undefined)).toEqual({});
  });
});

describe('logLevelForResponse', () => {
  it('maps status codes to levels', () => {
    expect(logLevelForResponse(200, 'GET', '/api/v1/groups')).toBe('info');
    expect(logLevelForResponse(404, 'GET', '/api/v1/groups')).toBe('warn');
    expect(logLevelForResponse(500, 'GET', '/api/v1/groups')).toBe('error');
    expect(logLevelForResponse(200, 'GET', '/api/v1/groups', new Error('boom'))).toBe('error');
  });

  it('is silent for health checks and CORS preflights', () => {
    expect(logLevelForResponse(200, 'GET', '/api/v1/health')).toBe('silent');
    expect(logLevelForResponse(204, 'OPTIONS', '/api/v1/groups')).toBe('silent');
  });
});

describe('user id for logs', () => {
  it('reads a named cookie', () => {
    expect(readCookie('theme=dark; access=abc%20def', 'access')).toBe('abc def');
    expect(readCookie('theme=dark', 'access')).toBeUndefined();
    expect(readCookie(undefined, 'access')).toBeUndefined();
  });

  it('decodes the subject without trusting the signature', () => {
    expect(decodeTokenSubject(tokenFor({ sub: 'user-1' }))).toBe('user-1');
    expect(decodeTokenSubject('not-a-token')).toBeUndefined();
    expect(decodeTokenSubject(tokenFor({ sub: 5 }))).toBeUndefined();
    expect(decodeTokenSubject(undefined)).toBeUndefined();
  });

  it('prefers the access cookie, then the bearer header, then anonymous', () => {
    const cookieToken = tokenFor({ sub: 'from-cookie' });
    const bearerToken = tokenFor({ sub: 'from-bearer' });

    expect(resolveLogUserId(requestWith({ cookie: `access=${cookieToken}` }), 'access')).toBe(
      'from-cookie',
    );
    expect(
      resolveLogUserId(requestWith({ authorization: `Bearer ${bearerToken}` }), 'access'),
    ).toBe('from-bearer');
    expect(resolveLogUserId(requestWith({}), 'access')).toBe('anonymous');
  });
});
