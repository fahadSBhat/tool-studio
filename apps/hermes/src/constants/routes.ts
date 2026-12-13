export const ROUTES = {
  home: '/',
  login: '/login',
  loginCode: '/login-code',
  signup: '/signup',
  verifyEmail: '/verify-email',
  setPassword: '/set-password',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  dashboard: '/dashboard',
  studio: '/studio',
} as const;

export const UN_PROTECTED_ROUTES: string[] = [
  ROUTES.home,
  ROUTES.login,
  ROUTES.loginCode,
  ROUTES.signup,
  ROUTES.verifyEmail,
  ROUTES.forgotPassword,
  ROUTES.resetPassword,
];
