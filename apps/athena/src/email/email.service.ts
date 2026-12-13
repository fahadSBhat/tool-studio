import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Envs } from '../config/config';
import { ResendEmailProvider } from './email.resend';
import { SmtpEmailProvider } from './email.smtp';
import type { Email, EmailProvider } from './email.types';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly provider?: EmailProvider;
  private readonly isProduction: boolean;

  constructor(
    smtp: SmtpEmailProvider,
    resend: ResendEmailProvider,
    config: ConfigService<Envs, true>,
  ) {
    this.provider = [smtp, resend].find((candidate) => candidate.isConfigured);
    this.isProduction = config.get('isProduction', { infer: true });
  }

  send(email: Email): Promise<void> {
    if (this.provider) {
      return this.provider.send(email);
    }
    this.logger.warn(
      `No email provider configured; not sending "${email.subject}" to ${email.to.join(', ')}`,
    );
    if (!this.isProduction) {
      this.logger.debug(email.html);
    }
    return Promise.resolve();
  }
}
