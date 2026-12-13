const STATUS_MESSAGES: Record<number, string> = {
  400: 'The request was not valid. Check what you entered and try again.',
  401: 'Your session has ended. Sign in again.',
  403: 'You do not have permission to do this.',
  404: 'We could not find what you asked for.',
  409: 'This conflicts with something that already exists.',
  413: 'That is too large to send.',
  422: 'Some of the information is not valid.',
  429: 'Too many attempts. Wait a moment and try again.',
};

export const NETWORK_ERROR_MESSAGE =
  'We could not reach the server. Check your connection and try again.';

const SERVER_ERROR_MESSAGE = 'Something went wrong on our side. Try again in a moment.';
const FALLBACK_MESSAGE = 'Something went wrong. Try again.';

type Issue = { path?: unknown; message?: unknown };

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const describeIssue = (issue: Issue): string | undefined => {
  if (!isText(issue.message)) return undefined;
  return isText(issue.path) ? `${issue.path}: ${issue.message}` : issue.message;
};

const readIssues = (body: Record<string, unknown>): string[] =>
  Array.isArray(body.issues)
    ? body.issues
        .map((issue) =>
          typeof issue === 'object' && issue !== null ? describeIssue(issue as Issue) : undefined,
        )
        .filter(isText)
    : [];

const readApiMessage = (body: unknown): string | undefined => {
  if (typeof body !== 'object' || body === null) return undefined;
  const record = body as Record<string, unknown>;
  const issues = readIssues(record);
  if (issues.length > 0) return issues.join('. ');
  if (isText(record.message)) return record.message;
  if (Array.isArray(record.message)) {
    const parts = record.message.filter(isText);
    if (parts.length > 0) return parts.join('. ');
  }
  return undefined;
};

export const getErrorMessage = (status: number, body: unknown): string =>
  readApiMessage(body) ??
  STATUS_MESSAGES[status] ??
  (status >= 500 ? SERVER_ERROR_MESSAGE : FALLBACK_MESSAGE);
