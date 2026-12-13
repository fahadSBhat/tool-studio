import type { Cache } from '@nestjs/cache-manager';

const VERSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Joins key parts: `buildCacheKey('groups', 'list', 20, 0)` -> `groups:list:20:0`. */
export function buildCacheKey(...parts: Array<string | number | undefined>): string {
  return parts.map((part) => part ?? '').join(':');
}

/**
 * Namespaces are invalidated by bumping a version number that is part of every key, because
 * cache-manager cannot delete by pattern. Old entries simply expire.
 */
export async function getCacheVersion(cache: Cache, namespace: string): Promise<number> {
  return (await cache.get<number>(buildCacheKey(namespace, 'version'))) ?? 0;
}

export async function bumpCacheVersion(cache: Cache, namespace: string): Promise<void> {
  await cache.set(buildCacheKey(namespace, 'version'), Date.now(), VERSION_TTL_MS);
}
