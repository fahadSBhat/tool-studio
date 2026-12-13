import { Processor, WorkerHost } from '@nestjs/bullmq';
import { UnrecoverableError } from 'bullmq';
import type { Job } from 'bullmq';
import { EmailService } from '../email/email.service';
import type { Email } from '../email/email.types';
import { COMS_JOBS, COMS_QUEUE } from './coms.constants';

@Processor(COMS_QUEUE)
export class ComsProcessor extends WorkerHost {
  constructor(private readonly emailService: EmailService) {
    super();
  }

  /** Awaits all work, so a failure fails the job and triggers BullMQ's retry/backoff. */
  async process(job: Job<Email>): Promise<void> {
    switch (job.name) {
      case COMS_JOBS.sendEmail:
        await this.emailService.send(job.data);
        return;
      default:
        // Retrying cannot fix an unknown job name, so fail it right away.
        throw new UnrecoverableError(`Unknown job "${job.name}" on the ${COMS_QUEUE} queue`);
    }
  }
}
