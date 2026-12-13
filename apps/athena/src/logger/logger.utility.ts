import type { IncomingMessage } from 'node:http';

export const EXCLUDED_LOG_HEADERS: ReadonlySet<string> = new Set([
  'accept',
  'accept-encoding',
  'access-control-allow-credentials',
  'access-control-allow-headers',
  'access-control-allow-methods',
  'access-control-allow-origin',
  'access-control-expose-headers',
  'access-control-max-age',
  'access-control-request-headers',
  'authorization',
  'connection',
  'content-security-policy',
  'cookie',
  'cross-origin-opener-policy',
  'cross-origin-resource-policy',
  'origin-agent-cluster',
  'referrer-policy',
  'set-cookie',
  'strict-transport-security',
  'x-api-key',
  'x-content-type-options',
  'x-dns-prefetch-control',
  'x-download-options',
  'x-frame-options',
  'x-permitted-cross-domain-policies',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset',
  'x-xss-protection',
]);

export const UNKNOWN_USER_ID = 'anonymous';

const SILENT_METHODS: ReadonlySet<string> = new Set(['OPTIONS']);
const SILENT_URL_SUFFIXES = ['/health'];

export function filterHeaders(headers: Record<string, unknown> = {}): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(headers).filter(([name]) => !EXCLUDED_LOG_HEADERS.has(name.toLowerCase())),
  );
}

export function logLevelForResponse(
  statusCode: number,
  method: string | undefined,
  url: string | undefined,
  error?: Error,
): 'silent' | 'error' | 'warn' | 'info' {
  if ((method && SILENT_METHODS.has(method)) || SILENT_URL_SUFFIXES.some((s) => url?.endsWith(s))) {
    return 'silent';
  }
  if (statusCode >= 500 || error) {
    return 'error';
  }
  if (statusCode >= 400) {
    return 'warn';
  }
  return 'info';
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) {
    return undefined;
  }
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator > 0 && part.slice(0, separator).trim() === name) {
      return decodeURIComponent(part.slice(separator + 1).trim());
    }
  }
  return undefined;
}

export function readBearerToken(header: string | undefined): string | undefined {
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
}

export function decodeTokenSubject(token: string | undefined): string | undefined {
  const payload = token?.split('.')[1];
  if (!payload) {
    return undefined;
  }
  try {
    const decoded: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof decoded === 'object' && decoded !== null && 'sub' in decoded) {
      return typeof decoded.sub === 'string' ? decoded.sub : undefined;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function resolveLogUserId(request: IncomingMessage, accessTokenCookieName: string): string {
  const token =
    readCookie(request.headers.cookie, accessTokenCookieName) ??
    readBearerToken(request.headers.authorization);
  return decodeTokenSubject(token) ?? UNKNOWN_USER_ID;
}
