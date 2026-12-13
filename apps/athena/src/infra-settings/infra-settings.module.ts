import { Module } from '@nestjs/common';
import { InfraSettingsAdminController, InfraSettingsController } from './infra-settings.controller';
import { InfraSettingsService } from './infra-settings.service';

@Module({
  controllers: [InfraSettingsController, InfraSettingsAdminController],
  providers: [InfraSettingsService],
  exports: [InfraSettingsService],
})
export class InfraSettingsModule {}
