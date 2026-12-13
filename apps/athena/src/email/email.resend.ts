import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type { Envs } from '../config/config';
import type { Email, EmailProvider } from './email.types';

@Injectable()
export class ResendEmailProvider implements EmailProvider {
  readonly name = 'resend';
  private readonly client?: Resend;
  private readonly from: string;

  constructor(config: ConfigService<Envs, true>) {
    const { apiKey, from } = config.get('resend', { infer: true });
    this.from = from;
    this.client = apiKey ? new Resend(apiKey) : undefined;
  }

  get isConfigured(): boolean {
    return Boolean(this.client);
  }

  async send(email: Email): Promise<void> {
    if (!this.client) {
      throw new Error('Resend is not configured');
    }
    const { error } = await this.client.emails.send({
      from: this.from,
      to: email.to,
      subject: email.subject,
      html: email.html,
    });
    if (error) {
      throw new Error(`Resend rejected the email: ${error.name}: ${error.message}`);
    }
  }
}
