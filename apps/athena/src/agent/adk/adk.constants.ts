import { MAX_REPAIRS } from '../agent.constants';

export const ADK_APP_NAME = 'tool-studio';
export const ADK_USER_ID = 'tool-studio-run';

export const MAX_DRAFTS = MAX_REPAIRS + 1;

export const MAX_PARSE_ATTEMPTS = 2;

export const STATE = {
  prompt: 'prompt',
  answers: 'answers',
  base: 'base',
  plan: 'plan',
  codeEnabled: 'codeEnabled',
  style: 'style',
  intakeRaw: 'intakeRaw',
  planRaw: 'planRaw',
  draftRaw: 'draftRaw',
  intake: 'intake',
  tier: 'tier',
  outcome: 'outcome',
  draft: 'draft',
  issues: 'issues',
  spec: 'spec',
  result: 'result',
  parseFailed: 'parseFailed',
  repairs: 'repairs',
} as const;

export const AGENT = {
  intake: 'IntakeAgent',
  intakeParser: 'IntakeParser',
  intakeLoop: 'IntakeLoop',
  gate: 'PlanGate',
  planner: 'PlannerAgent',
  planParser: 'PlanParser',
  planLoop: 'PlanLoop',
  planPipeline: 'PlanPipeline',
  specDrafter: 'SpecDrafter',
  specVerifier: 'SpecVerifier',
  specLoop: 'SpecBuildLoop',
  codeDrafter: 'CodeDrafter',
  codeChecker: 'CodeChecker',
  codeLoop: 'CodeBuildLoop',
} as const;
