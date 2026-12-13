const EMAIL_COLORS = {
  text: '#1f2937',
  textMuted: '#6b7280',
  primary: '#2563eb',
  primaryForeground: '#ffffff',
  primarySurface: '#eff6ff',
  primaryStrong: '#1d4ed8',
} as const;

const WRAPPER_START = `<div style="max-width: 480px; margin: auto; font-family: Arial, sans-serif; color: ${EMAIL_COLORS.text};">`;
const WRAPPER_END = `</div>`;
const BUTTON_STYLE = `display: inline-block; padding: 10px 20px; background: ${EMAIL_COLORS.primary}; color: ${EMAIL_COLORS.primaryForeground}; border-radius: 6px; text-decoration: none;`;
const CODE_STYLE = `display: inline-block; padding: 10px 20px; font-size: 24px; font-weight: bold; letter-spacing: 4px; background: ${EMAIL_COLORS.primarySurface}; color: ${EMAIL_COLORS.primaryStrong}; border-radius: 6px;`;
const MUTED_STYLE = `font-size: 12px; color: ${EMAIL_COLORS.textMuted};`;

export const EMAIL_TEMPLATES = {
  verifyEmail: {
    subject: 'Verify your email address',
    html: `${WRAPPER_START}
  <h2>Welcome to Tool Studio</h2>
  <p>Confirm your email address to create your account.</p>
  <p><a href="{{link}}" style="${BUTTON_STYLE}">Verify email</a></p>
  <p style="${MUTED_STYLE}">This link expires in {{minutes}} minutes. If you did not request an account, ignore this email.</p>
${WRAPPER_END}`,
  },
  resetPassword: {
    subject: 'Reset your password',
    html: `${WRAPPER_START}
  <h2>Reset your password</h2>
  <p>We received a request to reset your password.</p>
  <p><a href="{{link}}" style="${BUTTON_STYLE}">Choose a new password</a></p>
  <p style="${MUTED_STYLE}">This link expires in {{minutes}} minutes. If you did not ask for this, ignore this email.</p>
${WRAPPER_END}`,
  },
  loginOtp: {
    subject: 'Your sign-in code',
    html: `
  <h2>Your sign-in code</h2>
  <p>Use this code to sign in:</p>
  <p><span style="${CODE_STYLE}">{{code}}</span></p>
  <p style="${MUTED_STYLE}">The code expires in a few minutes. Never share it. If you did not request it, ignore this email.</p>
${WRAPPER_END}`,
  },
} as const;

export type EmailTemplateName = keyof typeof EMAIL_TEMPLATES;
