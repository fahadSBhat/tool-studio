import type { INestApplicationContext, ModuleMetadata } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module';
import { AuthGuard, GroupsGuard, RolesGuard, UnProtectedGuard } from '../auth/auth.guards';
import { BullMqModule } from '../bullMq/bullmq.module';
import { CacheModule } from '../cache';
import { ComsModule } from '../coms/coms.module';
import { ConfigModule } from '../config';
import { DatabaseModule } from '../database/database.module';
import { AllExceptionsFilter } from '../exceptions';
import { GroupModule } from '../group/group.module';
import { HealthModule } from '../health/health.module';
import { InfraSettingsModule } from '../infra-settings/infra-settings.module';
import { Logger, LoggerModule } from '../logger';
import { OtpModule } from '../otp/otp.module';
import { RedisModule } from '../redis/redis.module';
import { ThrottleModule, ThrottlerGuard } from '../throttle';
import { AgentModule } from '../agent/agent.module';
import { ToolModule } from '../tool/tool.module';
import { UserModule } from '../user/user.module';

type AppModules = {
  imports: NonNullable<ModuleMetadata['imports']>;
  controllers: NonNullable<ModuleMetadata['controllers']>;
  providers: NonNullable<ModuleMetadata['providers']>;
};

export function setupCommonBootstrapping(app: INestApplicationContext): void {
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
}

export function getAppModules(): AppModules {
  return {
    imports: [
      ConfigModule,
      LoggerModule,
      DatabaseModule,
      RedisModule,
      CacheModule,
      ThrottleModule,
      BullMqModule,
      ComsModule,
      OtpModule,
      HealthModule,

      AuthModule,
      UserModule,
      GroupModule,
      AgentModule,
      ToolModule,

      InfraSettingsModule,
    ],
    controllers: [],
    providers: [
      { provide: APP_FILTER, useClass: AllExceptionsFilter },
      { provide: APP_GUARD, useClass: ThrottlerGuard },
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: APP_GUARD, useClass: UnProtectedGuard },
      { provide: APP_GUARD, useClass: RolesGuard },
      { provide: APP_GUARD, useClass: GroupsGuard },
    ],
  };
}
