export const SIGNUP_TEXT = {
  title: 'Create your account',
  description: 'We email you a link to confirm your address. Your guest tools are kept.',
  submit: 'Email me a link',
  doneTitle: 'Check your email',
  doneDescription:
    'If the address can be used, we sent you a link. Open it to confirm your email and set your password.',
} as const;

export const API_ENDPOINTS = {
  SIGNUP: '/api/v1/auth/signup',
} as const;
