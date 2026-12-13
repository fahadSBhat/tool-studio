import type { StyleName } from '@/types/studio';

export const STUDIO_TEXT = {
  appName: 'Tool Studio',
  appsLabel: 'Your apps',
  noApps: 'No apps yet. Describe one to start.',
  newApp: 'New app',
  share: 'Share',
  chat: 'Chat',
  preview: 'Preview',
} as const;

/** The visual styles the API accepts, in the order the planner offers them. */
export const STYLE_NAMES = [
  'Modern',
  'Minimal',
  'Creative',
  'Professional',
  'Friendly',
] as const satisfies readonly StyleName[];

/** Where the chosen style is remembered in this browser. */
export const STYLE_STORAGE_KEY = 'studio.style';

export const API_ENDPOINTS = {
  TOOLS: '/api/v1/tools',
} as const;

export const PLAN_STEPS = [
  'Reading your request',
  'Checking what is missing',
  'Drafting the plan',
] as const;

export const BUILD_STEPS = [
  'Following the plan',
  'Assembling the tool',
  'Checking the result',
] as const;

export const STEP_SECONDS = { planner: 3, executor: 5 } as const;
