import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { buildCacheKey, bumpCacheVersion, getCacheVersion } from './cache.utility';

const CACHE_PROPERTY = 'cacheManager';

type CacheHost = { cacheManager: Cache };
type CacheEvictOptions = { argsIndexes?: number[] };
type AsyncMethod = (this: CacheHost, ...args: unknown[]) => Promise<unknown>;

function buildMethodCacheKey(namespace: string, version: number, args: unknown[]): string {
  return args.length > 0
    ? buildCacheKey(namespace, version, JSON.stringify(args))
    : buildCacheKey(namespace, version);
}

export function Cacheable(namespace: string, ttlMs: number) {
  return (target: object, _propertyKey: string | symbol, descriptor: PropertyDescriptor) => {
    Inject(CACHE_MANAGER)(target, CACHE_PROPERTY);
    const originalMethod: AsyncMethod = descriptor.value;

    descriptor.value = async function (this: CacheHost, ...args: unknown[]) {
      const version = await getCacheVersion(this.cacheManager, namespace);
      const key = buildMethodCacheKey(namespace, version, args);
      const cached = await this.cacheManager.get(key);
      if (cached !== undefined && cached !== null) {
        return cached;
      }
      const result = await originalMethod.apply(this, args);
      if (result !== undefined && result !== null) {
        await this.cacheManager.set(key, result, ttlMs);
      }
      return result;
    };
  };
}

export function CacheEvict(namespace: string, options: CacheEvictOptions = {}) {
  return (target: object, _propertyKey: string | symbol, descriptor: PropertyDescriptor) => {
    Inject(CACHE_MANAGER)(target, CACHE_PROPERTY);
    const originalMethod: AsyncMethod = descriptor.value;

    descriptor.value = async function (this: CacheHost, ...args: unknown[]) {
      const result = await originalMethod.apply(this, args);
      if (options.argsIndexes) {
        const version = await getCacheVersion(this.cacheManager, namespace);
        const keyArguments = options.argsIndexes.map((index) => args[index]);
        await this.cacheManager.del(buildMethodCacheKey(namespace, version, keyArguments));
      } else {
        await bumpCacheVersion(this.cacheManager, namespace);
      }
      return result;
    };
  };
}
