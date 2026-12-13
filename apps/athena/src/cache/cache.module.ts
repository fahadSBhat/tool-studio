import { CacheModule as NestCacheModule } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import { createKeyv } from '@keyv/redis';
import type { Envs } from '../config/config';

/** App-wide cache (`CACHE_MANAGER`) backed by Redis through Keyv. TTLs are in milliseconds. */
export const CacheModule = NestCacheModule.registerAsync({
  isGlobal: true,
  inject: [ConfigService],
  useFactory: (config: ConfigService<Envs, true>) => {
    const { host, port, username, password, ttl, prefix } = config.get('redis', { infer: true });
    const credentials =
      username || password
        ? `${encodeURIComponent(username ?? '')}:${encodeURIComponent(password ?? '')}@`
        : '';

    return {
      ttl: ttl * 1000,
      stores: [
        createKeyv(`redis://${credentials}${host}:${port}`, { namespace: `${prefix}cache` }),
      ],
    };
  },
});
