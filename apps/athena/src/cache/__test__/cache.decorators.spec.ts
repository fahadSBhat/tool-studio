import type { Cache } from '@nestjs/cache-manager';
import { describe, expect, it, vi } from 'vitest';
import { CacheEvict, Cacheable } from '../cache.decorators';

const NAMESPACE = 'widgets';
const TTL_MS = 1000;

function createMemoryCache() {
  const entries = new Map<string, unknown>();
  const cache = {
    del: vi.fn(async (key: string) => entries.delete(key)),
    get: vi.fn(async (key: string) => entries.get(key)),
    set: vi.fn(async (key: string, value: unknown) => {
      entries.set(key, value);
      return value;
    }),
  };
  return { cache, entries };
}

function createService() {
  const { cache, entries } = createMemoryCache();
  const load = vi.fn(async (query: { limit: number }) => ({ items: [query.limit] }));
  const loadNothing = vi.fn(async () => undefined);

  class WidgetService {
    cacheManager = cache as unknown as Cache;

    @Cacheable(NAMESPACE, TTL_MS)
    list(query: { limit: number }) {
      return load(query);
    }

    @Cacheable(NAMESPACE, TTL_MS)
    missing() {
      return loadNothing();
    }

    @CacheEvict(NAMESPACE)
    async rename() {
      return 'renamed';
    }

    @CacheEvict(NAMESPACE, { argsIndexes: [0] })
    async touch(query: { limit: number }) {
      return query.limit;
    }

    @CacheEvict(NAMESPACE)
    async fail() {
      throw new Error('boom');
    }
  }

  return { service: new WidgetService(), load, loadNothing, cache, entries };
}

describe('Cacheable', () => {
  it('runs the method once for identical arguments', async () => {
    const { service, load } = createService();

    const first = await service.list({ limit: 10 });
    const second = await service.list({ limit: 10 });

    expect(second).toEqual(first);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('caches separately per arguments', async () => {
    const { service, load } = createService();

    await service.list({ limit: 10 });
    await service.list({ limit: 20 });

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('stores the result with the given ttl', async () => {
    const { service, cache } = createService();

    await service.list({ limit: 10 });

    expect(cache.set).toHaveBeenCalledWith(
      expect.stringContaining('widgets:0:'),
      expect.anything(),
      TTL_MS,
    );
  });

  it('does not store an undefined result', async () => {
    const { service, loadNothing } = createService();

    await service.missing();
    await service.missing();

    expect(loadNothing).toHaveBeenCalledTimes(2);
  });
});

describe('CacheEvict', () => {
  it('invalidates cached entries of the namespace after the method succeeds', async () => {
    const { service, load } = createService();

    await service.list({ limit: 10 });
    await service.rename();
    await service.list({ limit: 10 });

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('returns the method result', async () => {
    const { service } = createService();

    await expect(service.rename()).resolves.toBe('renamed');
  });

  it('keeps the cache when the method throws', async () => {
    const { service, load } = createService();

    await service.list({ limit: 10 });
    await expect(service.fail()).rejects.toThrow('boom');
    await service.list({ limit: 10 });

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('evicts only the entry built from the selected arguments', async () => {
    const { service, load } = createService();

    await service.list({ limit: 10 });
    await service.list({ limit: 20 });
    await service.touch({ limit: 10 });
    await service.list({ limit: 10 });
    await service.list({ limit: 20 });

    expect(load).toHaveBeenCalledTimes(3);
  });
});
