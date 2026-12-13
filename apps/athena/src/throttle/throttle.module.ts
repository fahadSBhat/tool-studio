import { ConfigService } from '@nestjs/config';
import { ThrottlerModule as NestThrottlerModule } from '@nestjs/throttler';
import type { Envs } from '../config/config';
import { RedisService } from '../redis/redis.service';
import { ThrottlerStorageRedisService } from './throttle.storage';

/**
 * Three named windows (short / medium / long) applied to every route. Override one per route
 * with `@Throttle({ long: { limit, ttl } })`. The guard itself is registered as an APP_GUARD.
 */
export const ThrottleModule = NestThrottlerModule.forRootAsync({
  inject: [ConfigService, RedisService],
  useFactory: (config: ConfigService<Envs, true>, redis: RedisService) => {
    const { short, medium, long } = config.get('throttle', { infer: true });
    const { prefix } = config.get('redis', { infer: true });

    return {
      storage: new ThrottlerStorageRedisService(redis.client, prefix),
      throttlers: [
        { name: 'short', ...short },
        { name: 'medium', ...medium },
        { name: 'long', ...long },
      ],
    };
  },
});
