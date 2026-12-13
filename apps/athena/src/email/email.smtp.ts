import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { Envs } from '../config/config';
import type { Email, EmailProvider } from './email.types';

@Injectable()
export class SmtpEmailProvider implements EmailProvider {
  readonly name = 'smtp';
  private readonly transporter?: Transporter;
  private readonly from: string;

  constructor(config: ConfigService<Envs, true>) {
    const smtp = config.get('smtp', { infer: true });
    this.from = smtp.from;
    this.transporter = smtp.host
      ? createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          auth: smtp.user && smtp.password ? { user: smtp.user, pass: smtp.password } : undefined,
        })
      : undefined;
  }

  get isConfigured(): boolean {
    return Boolean(this.transporter);
  }

  async send(email: Email): Promise<void> {
    if (!this.transporter) {
      throw new Error('SMTP is not configured');
    }
    await this.transporter.sendMail({
      from: this.from,
      to: email.to,
      subject: email.subject,
      html: email.html,
    });
  }
}
