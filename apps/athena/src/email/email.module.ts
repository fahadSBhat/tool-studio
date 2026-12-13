import { Module } from '@nestjs/common';
import { ResendEmailProvider } from './email.resend';
import { EmailService } from './email.service';
import { SmtpEmailProvider } from './email.smtp';

@Module({
  providers: [SmtpEmailProvider, ResendEmailProvider, EmailService],
  exports: [EmailService],
})
export class EmailModule {}
