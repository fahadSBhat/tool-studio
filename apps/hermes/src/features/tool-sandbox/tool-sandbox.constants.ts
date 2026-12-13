export const SANDBOX_TEXT = {
  loading: 'Starting your tool...',
  runtimeError: 'We could not load the tool runtime. Reload the page and try again.',
  blocked: 'This tool was stopped because it sent too many requests.',
  tooLarge: 'That is too much data to save at once.',
  tooMany: 'Too many requests. Slow down and try again.',
  badRequest: 'That request was not valid.',
  frameTitle: 'Tool preview (sandboxed)',
  reload: 'Reload tool',
} as const;

/**
 * CSS variables copied from the app's theme into the sandbox page, so the tool follows light and dark.
 * This is every variable the UI kit's theme defines in `:root` (a test keeps the two in step), because
 * the Tailwind classes and the kit's components inside the tool refer to them.
 */
export const THEME_VARIABLES = [
  'radius',
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'overlay',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'destructive-foreground',
  'success',
  'success-foreground',
  'warning',
  'warning-foreground',
  'info',
  'info-foreground',
  'border',
  'input',
  'ring',
  'verified',
  'brand-from',
  'brand-to',
] as const;

/**
 * Tells the browser what the sandboxed page may do: run its own inline script and style, show images
 * that are inlined as data, and nothing else. No network, no forms, no frames, no workers.
 */
export const SANDBOX_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  "connect-src 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "media-src 'none'",
  "worker-src 'none'",
  "base-uri 'none'",
].join('; ');

/** Limits on what a tool may ask the host to do. */
export const BRIDGE_LIMITS = {
  /** Largest JSON payload a single call may carry. */
  maxBytes: 20_000,
  /** Calls allowed per window. */
  maxCalls: 20,
  windowMs: 10_000,
  /** After this many refused calls the frame is removed. */
  maxRefused: 40,
} as const;

export const BRIDGE_TIMEOUT_MS = 15_000;

/**
 * What the sandboxed frame may do. Forms are allowed so React `onSubmit` handlers run (without this the
 * browser never fires the event), but the CSP's `form-action 'none'` stops any form from sending data
 * or navigating. There is deliberately no allow-same-origin, allow-popups, allow-modals or
 * allow-top-navigation.
 */
export const SANDBOX_FLAGS = 'allow-scripts allow-forms';
