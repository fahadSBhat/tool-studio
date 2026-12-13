export const FORGOT_PASSWORD_TEXT = {
  title: 'Forgot your password?',
  description: 'Enter your email and we will send you a link to choose a new one.',
  submit: 'Send reset link',
  doneTitle: 'Check your inbox',
  doneDescription:
    'If an account exists for that email, a reset link is on its way. The link expires in 60 minutes.',
} as const;

export const API_ENDPOINTS = {
  FORGOT_PASSWORD: '/api/v1/auth/forgot-password',
} as const;
