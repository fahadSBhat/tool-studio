export const SET_PASSWORD_TEXT = {
  title: 'Set your password',
  description: 'Your email is verified. Choose a password to sign in with next time.',
  signedInAs: 'Signed in as',
  submit: 'Save password',
} as const;

export const API_ENDPOINTS = {
  SET_PASSWORD: '/api/v1/auth/password',
} as const;
