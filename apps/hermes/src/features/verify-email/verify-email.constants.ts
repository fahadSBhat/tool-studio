export const VERIFY_EMAIL_TEXT = {
  continue: 'Create my account',
  checking: {
    title: 'Checking your link',
    description: 'One moment...',
  },
  confirm: {
    title: 'Confirm your email',
    description: 'Create an account for this email address and sign in?',
  },
  success: {
    title: 'Email verified',
    description: 'Taking you to set your password.',
  },
  invalid: {
    title: 'Link not valid',
    description:
      'This link is invalid, has expired or was already used. Sign up again for a new link, or sign in if you already have an account.',
  },
} as const;

export const API_ENDPOINTS = {
  VERIFY_EMAIL: '/api/v1/auth/verify-email',
  PREVIEW: '/api/v1/auth/verify-email/preview',
} as const;
