export const RESET_PASSWORD_TEXT = {
  title: 'Choose a new password',
  description: 'Pick a password you have not used before.',
  submit: 'Update password',
  checking: {
    title: 'Checking your link',
    description: 'One moment...',
  },
  success: {
    title: 'Password updated',
    description: 'You can now sign in with your new password.',
  },
  invalid: {
    title: 'Link not valid',
    description: 'This link is invalid, has expired or was already used. Request a new one.',
  },
} as const;

export const API_ENDPOINTS = {
  PREVIEW: '/api/v1/auth/reset-password/preview',
  RESET: '/api/v1/auth/reset-password',
} as const;
