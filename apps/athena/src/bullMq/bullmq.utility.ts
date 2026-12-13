import type { IncomingMessage, ServerResponse } from 'node:http';
import { safeEqual } from '../utilities/crypto';

type BasicAuthCredentials = { user?: string; password?: string };

/**
 * HTTP basic auth for the Bull Board UI, as a connect-style middleware. Bull Board is mounted
 * outside Nest's controllers, so the global guards do not protect it. With no credentials
 * configured it answers 404, which keeps the UI off by default.
 */
export function createBasicAuthMiddleware({ user, password }: BasicAuthCredentials) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!user || !password) {
      res.statusCode = 404;
      res.end();
      return;
    }

    const [scheme, encoded] = (req.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() === 'basic' && encoded) {
      const decoded = Buffer.from(encoded, 'base64').toString('utf8');
      const separator = decoded.indexOf(':');
      if (separator > -1) {
        const givenUser = decoded.slice(0, separator);
        const givenPassword = decoded.slice(separator + 1);
        // Evaluate both so the comparison time does not reveal which one was wrong.
        const userMatches = safeEqual(givenUser, user);
        const passwordMatches = safeEqual(givenPassword, password);
        if (userMatches && passwordMatches) {
          next();
          return;
        }
      }
    }

    res.statusCode = 401;
    res.setHeader('WWW-Authenticate', 'Basic realm="Bull Board", charset="UTF-8"');
    res.end('Unauthorized');
  };
}

/** True for `basePath` itself and everything below it, but not for `/api/bullmq-other`. */
export function isUnderPath(url: string, basePath: string): boolean {
  const path = url.split('?')[0] ?? '';
  return path === basePath || path.startsWith(`${basePath}/`);
}
