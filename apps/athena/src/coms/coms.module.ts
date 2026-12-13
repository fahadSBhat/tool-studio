import { BullBoardModule } from '@bull-board/nestjs';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { COMS_DEFAULT_JOB_OPTIONS, COMS_QUEUE } from './coms.constants';
import { ComsService } from './coms.service';

@Global()
@Module({
  imports: [
    EmailModule,
    BullModule.registerQueue({ name: COMS_QUEUE, defaultJobOptions: COMS_DEFAULT_JOB_OPTIONS }),
    BullBoardModule.forFeature({ name: COMS_QUEUE, adapter: BullMQAdapter }),
  ],
  providers: [ComsService],
  exports: [ComsService],
})
export class ComsModule {}
