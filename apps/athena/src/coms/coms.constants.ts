export const COMS_QUEUE = 'coms';

export const COMS_JOBS = {
  sendEmail: 'send-email',
} as const;

export const COMS_DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: true,
  // Failed jobs keep their payload (it can contain one-time links), so expire them.
  removeOnFail: { age: 24 * 60 * 60, count: 1000 },
} as const;
