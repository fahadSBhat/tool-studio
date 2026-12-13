export const STUDIO_TEXT = {
  appName: 'Tool Studio',
  appsLabel: 'Your apps',
  noApps: 'No apps yet. Describe one to start.',
  newApp: 'New app',
  share: 'Share',
  chat: 'Chat',
  preview: 'Preview',
} as const;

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

export const STAGE_DELAY_MS = {
  planning: 3200,
  replanning: 2400,
  building: 6000,
} as const;
