export const LOGIN_CODE_TEXT = {
  title: 'Sign in with a code',
  requestDescription: 'We email a 6 digit code to an existing account.',
  verifyDescription: 'Enter the code we sent. It expires in a few minutes.',
  requestSubmit: 'Email me a code',
  verifySubmit: 'Sign in',
} as const;

export const API_ENDPOINTS = {
  REQUEST: '/api/v1/auth/otp/request',
  VERIFY: '/api/v1/auth/otp/verify',
} as const;
