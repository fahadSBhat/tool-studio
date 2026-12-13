import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { Envs } from '../../config/config';
import { EmailService } from '../email.service';
import type { ResendEmailProvider } from '../email.resend';
import type { SmtpEmailProvider } from '../email.smtp';
import type { Email, EmailProvider } from '../email.types';

const email: Email = { to: ['a@b.co'], subject: 'Hi', html: '<p>hi</p>' };

const provider = (
  name: string,
  isConfigured: boolean,
): EmailProvider & { send: ReturnType<typeof vi.fn> } => ({
  name,
  isConfigured,
  send: vi.fn().mockResolvedValue(undefined),
});

const config = { get: () => false } as unknown as ConfigService<Envs, true>;

const build = (smtp: EmailProvider, resend: EmailProvider) =>
  new EmailService(smtp as SmtpEmailProvider, resend as ResendEmailProvider, config);

describe('EmailService provider selection', () => {
  it('prefers SMTP when it is configured', async () => {
    const smtp = provider('smtp', true);
    const resend = provider('resend', true);

    await build(smtp, resend).send(email);

    expect(smtp.send).toHaveBeenCalledWith(email);
    expect(resend.send).not.toHaveBeenCalled();
  });

  it('falls back to Resend when SMTP is not configured', async () => {
    const smtp = provider('smtp', false);
    const resend = provider('resend', true);

    await build(smtp, resend).send(email);

    expect(resend.send).toHaveBeenCalledWith(email);
    expect(smtp.send).not.toHaveBeenCalled();
  });

  it('sends through no provider and does not throw when neither is configured', async () => {
    const smtp = provider('smtp', false);
    const resend = provider('resend', false);

    await expect(build(smtp, resend).send(email)).resolves.toBeUndefined();
    expect(smtp.send).not.toHaveBeenCalled();
    expect(resend.send).not.toHaveBeenCalled();
  });
});
