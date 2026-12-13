import { Module } from '@nestjs/common';
import { ComsProcessor } from '../coms/coms.processor';
import { EmailModule } from '../email/email.module';

/**
 * Register every BullMQ processor here. Only the worker process imports this module, so the API
 * process never consumes jobs.
 */
@Module({
  imports: [EmailModule],
  providers: [ComsProcessor],
})
export class ProcessorModule {}
