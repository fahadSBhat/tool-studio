import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service';

/** Exposes the shared ioredis client. Features should prefer the cache for caching. */
@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
