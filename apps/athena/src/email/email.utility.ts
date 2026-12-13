import { EMAIL_TEMPLATES } from './email.constants';
import type { EmailTemplateName } from './email.constants';
import type { Email } from './email.types';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderTemplate(
  name: EmailTemplateName,
  to: string,
  variables: Record<string, string | number>,
): Email {
  const template = EMAIL_TEMPLATES[name];
  const html = template.html.replace(/\{\{(\w+)\}\}/g, (_match, key: string) =>
    escapeHtml(String(variables[key] ?? '')),
  );
  return { to: [to], subject: template.subject, html };
}
