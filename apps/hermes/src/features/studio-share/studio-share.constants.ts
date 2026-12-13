export const SHARE_TEXT = {
  title: 'Share this tool',
  description: 'Anyone with the link can view it. No sign-in.',
  expires: 'Link expires',
  custom: 'Custom',
  customLabel: 'Custom expiry in minutes',
  customHint: 'minutes (max 1 year)',
  create: 'Create link',
  copy: 'Copy',
  copied: 'Copied',
  revoke: 'Revoke link',
  linkLabel: 'Share link',
  active: 'Link is live',
  demoNote: 'Demo mode: this link is not stored yet. Sharing is connected with the API.',
} as const;

export const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never' },
  { value: '60', label: '1 hour' },
  { value: '1440', label: '24 hours' },
  { value: '10080', label: '7 days' },
  { value: 'custom', label: 'Custom' },
] as const;

export const MAX_EXPIRY_MINUTES = 525600;
export const TOKEN_LENGTH = 24;
