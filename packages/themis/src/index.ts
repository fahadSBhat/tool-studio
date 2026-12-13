export const APP_CONSTANTS = {
  isServer: typeof window === 'undefined',
  appName: 'Tool Studio',
} as const;

export const HTTP_CONSTANTS = {
  unauthorizedStatus: 401,
  forbiddenStatus: 403,
  refreshPath: '/api/v1/auth/refresh',
  authPrefix: '/api/v1/auth/',
  mePath: '/auth/me',
} as const;

export const USER_ROLES = {
  admin: 'ADMIN',
  user: 'USER',
} as const;
export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const USER_KINDS = {
  guest: 'GUEST',
  member: 'MEMBER',
} as const;
export type UserKind = (typeof USER_KINDS)[keyof typeof USER_KINDS];

export const GROUPS = {
  superAdmin: 'super_admin',
  staff: 'staff',
  usersAdmin: 'users_admin',
  usersViewer: 'users_viewer',
  moderationAdmin: 'moderation_admin',
  moderationViewer: 'moderation_viewer',
  infrasettingAdmin: 'infrasetting_admin',
  infrasettingViewer: 'infrasetting_viewer',
  usageViewer: 'usage_viewer',
  generationViewer: 'generation_viewer',
} as const;
export type GroupName = (typeof GROUPS)[keyof typeof GROUPS];
