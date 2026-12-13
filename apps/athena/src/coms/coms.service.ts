import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { Email } from '../email/email.types';
import { COMS_JOBS, COMS_QUEUE } from './coms.constants';

/** Producer for outbound communication. Sending happens in the worker process. */
@Injectable()
export class ComsService {
  constructor(@InjectQueue(COMS_QUEUE) private readonly queue: Queue) {}

  async sendEmail(email: Email): Promise<void> {
    await this.queue.add(COMS_JOBS.sendEmail, email);
  }
}
