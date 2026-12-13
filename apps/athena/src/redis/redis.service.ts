import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Envs } from '../config/config';

/**
 * The one ioredis connection shared by throttling, OTP and cooldowns. BullMQ opens its own connections
 * from the same settings (it needs dedicated blocking connections for workers).
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly prefix: string;
  readonly client: Redis;

  constructor(config: ConfigService<Envs, true>) {
    const { host, port, username, password, prefix } = config.get('redis', { infer: true });
    this.prefix = prefix;
    this.client = new Redis({ host, port, username, password });
    this.client.on('error', (error: Error & { code?: string }) => {
      // AggregateError (connection refused on several addresses) has an empty message.
      this.logger.error(`Redis error: ${error.message || error.code || error.name}`);
    });
  }

  /** Builds a namespaced key: `<REDIS_PREFIX>part1:part2`. */
  key(...parts: Array<string | number>): string {
    return `${this.prefix}${parts.join(':')}`;
  }

  async ping(): Promise<boolean> {
    return (await this.client.ping()) === 'PONG';
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }
}
