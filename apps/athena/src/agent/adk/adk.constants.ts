import { MAX_REPAIRS } from '../agent.constants';

export const ADK_APP_NAME = 'tool-studio';
export const ADK_USER_ID = 'tool-studio-run';

/** One build plus up to MAX_REPAIRS repairs, the same budget as the LangGraph graphs. */
export const MAX_DRAFTS = MAX_REPAIRS + 1;

/** One model call plus one retry when the reply is not usable JSON, like `callParsed`. */
export const MAX_PARSE_ATTEMPTS = 2;

/** Session state keys shared by the agents. */
export const STATE = {
  prompt: 'prompt',
  answers: 'answers',
  base: 'base',
  plan: 'plan',
  codeEnabled: 'codeEnabled',
  style: 'style',
  /** Raw model text, written by the LLM agents through `outputKey`. */
  intakeRaw: 'intakeRaw',
  planRaw: 'planRaw',
  draftRaw: 'draftRaw',
  /** Parsed and checked values, written by the non-LLM agents. */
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
