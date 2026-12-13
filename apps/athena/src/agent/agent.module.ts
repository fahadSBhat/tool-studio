import { Module } from '@nestjs/common';
import { InfraSettingsModule } from '../infra-settings/infra-settings.module';
import { AgentService } from './agent.service';

@Module({
  imports: [InfraSettingsModule],
  providers: [AgentService],
  exports: [AgentService],
})
export class AgentModule {}
