import type { Issue, ToolSpec } from '@studio/daedalus';
import { LlmAgent, LoopAgent, SequentialAgent } from '@google/adk';
import type { BaseAgent, Context, ReadonlyContext } from '@google/adk';
import { CODE_MODEL_TIER } from '../agent.constants';
import type { ModelTier } from '../agent.constants';
import type { CompileResult } from '../agent.compile';
import { compileTool } from '../agent.compile';
import {
  BUILD_SYSTEM,
  CODE_BUILD_SYSTEM,
  CODE_REPAIR_SYSTEM,
  REPAIR_SYSTEM,
  buildUser,
  codeBuildUser,
  codeRepairUser,
  intakeSystem,
  intakeUser,
  planSystem,
  planUser,
  repairUser,
} from '../agent.prompts';
import type { Answer, Base, Intake, Plan, Tier } from '../agent.schemas';
import { CodeChecker, IntakeParser, PlanGate, PlanParser, SpecVerifier } from './adk.checkers';
import { AGENT, MAX_DRAFTS, MAX_PARSE_ATTEMPTS, STATE } from './adk.constants';
import { generateConfig } from './adk.model';

type Reader = Pick<ReadonlyContext, 'state'>;

const read = <T>(context: Reader, key: string): T | undefined => context.state.get<T>(key);

const issuesOf = (context: Reader): Issue[] => read<Issue[]>(context, STATE.issues) ?? [];

/** A model call: its system prompt, and the single user message it is sent. */
type Prompt = { system: string; user: string };

type DraftPrompt = (context: Reader) => Prompt;

export type AgentDeps = {
  model: (tier: ModelTier) => import('@google/adk').BaseLlm;
  compile?: (source: string) => Promise<CompileResult>;
};

/**
 * One LLM step. ADK would normally replay the whole conversation, add framework text and fill `{key}`
 * placeholders in the instruction. Prompts here are full of JSON braces and are built fresh for every
 * call, like the LangGraph nodes, so the system prompt comes from a provider function (not templated)
 * and the user message is set just before the call. The reply is kept as text in `outputKey`.
 */
const llmStep = (
  deps: AgentDeps,
  options: { name: string; tier: ModelTier; outputKey: string; prompt: DraftPrompt },
) =>
  new LlmAgent({
    name: options.name,
    model: deps.model(options.tier),
    instruction: (context) => options.prompt(context).system,
    beforeModelCallback: ({ context, request }) => {
      request.contents = [{ role: 'user', parts: [{ text: options.prompt(context).user }] }];
      return undefined;
    },
    includeContents: 'none',
    outputKey: options.outputKey,
    generateContentConfig: generateConfig(options.tier),
    disallowTransferToParent: true,
    disallowTransferToPeers: true,
  });

// ---------------------------------------------------------------------------
// Plan pipeline: intake (retry once on a bad reply) -> gate -> plan (retry once)
// ---------------------------------------------------------------------------

const intakePrompt: DraftPrompt = (context) => ({
  system: intakeSystem(read<boolean>(context, STATE.codeEnabled) === true),
  user: intakeUser(
    read<string>(context, STATE.prompt) ?? '',
    read<Answer[]>(context, STATE.answers) ?? [],
    read<Base | null>(context, STATE.base) ?? null,
  ),
});

const planPrompt: DraftPrompt = (context) => ({
  system: planSystem(read<Tier>(context, STATE.tier) ?? 'SPEC'),
  user: planUser(
    read<string>(context, STATE.prompt) ?? '',
    read<Answer[]>(context, STATE.answers) ?? [],
    read<Intake>(context, STATE.intake) as Intake,
    read<Base | null>(context, STATE.base) ?? null,
  ),
});

/** The planner stops early when the gate already settled the outcome or the intake was unusable. */
const skipPlanner = (context: Context) =>
  read(context, STATE.outcome) || read(context, STATE.parseFailed)
    ? { role: 'model', parts: [{ text: 'plan: skipped' }] }
    : undefined;

export const createPlanPipeline = (deps: AgentDeps): BaseAgent =>
  new SequentialAgent({
    name: AGENT.planPipeline,
    subAgents: [
      new LoopAgent({
        name: AGENT.intakeLoop,
        maxIterations: MAX_PARSE_ATTEMPTS,
        subAgents: [
          llmStep(deps, {
            name: AGENT.intake,
            tier: 'fast',
            outputKey: STATE.intakeRaw,
            prompt: intakePrompt,
          }),
          new IntakeParser({ name: AGENT.intakeParser }),
        ],
      }),
      new PlanGate({ name: AGENT.gate }),
      new LoopAgent({
        name: AGENT.planLoop,
        maxIterations: MAX_PARSE_ATTEMPTS,
        beforeAgentCallback: skipPlanner,
        subAgents: [
          llmStep(deps, {
            name: AGENT.planner,
            tier: 'fast',
            outputKey: STATE.planRaw,
            prompt: planPrompt,
          }),
          new PlanParser({ name: AGENT.planParser }),
        ],
      }),
    ],
  });

// ---------------------------------------------------------------------------
// Spec build: draft -> verify, looping while the verifier reports issues
// ---------------------------------------------------------------------------

const specPrompt: DraftPrompt = (context) => {
  const issues = issuesOf(context);
  if (issues.length > 0) {
    return {
      system: REPAIR_SYSTEM,
      user: repairUser(read(context, STATE.draft) ?? null, issues),
    };
  }
  return {
    system: BUILD_SYSTEM,
    user: buildUser(
      read<string>(context, STATE.prompt) ?? '',
      read<Answer[]>(context, STATE.answers) ?? [],
      read<Plan | null>(context, STATE.plan) ?? null,
      read<ToolSpec | null>(context, STATE.base) ?? null,
    ),
  };
};

export const createSpecBuildLoop = (deps: AgentDeps): BaseAgent =>
  new LoopAgent({
    name: AGENT.specLoop,
    maxIterations: MAX_DRAFTS,
    subAgents: [
      llmStep(deps, {
        name: AGENT.specDrafter,
        tier: 'strong',
        outputKey: STATE.draftRaw,
        prompt: specPrompt,
      }),
      new SpecVerifier({ name: AGENT.specVerifier }),
    ],
  });

// ---------------------------------------------------------------------------
// Code build: draft -> check (manifest, scan, compile), looping on issues
// ---------------------------------------------------------------------------

const codePrompt: DraftPrompt = (context) => {
  const issues = issuesOf(context);
  if (issues.length > 0) {
    return {
      system: CODE_REPAIR_SYSTEM,
      user: codeRepairUser(read(context, STATE.draft) ?? null, issues),
    };
  }
  return {
    system: CODE_BUILD_SYSTEM,
    user: codeBuildUser(
      read<string>(context, STATE.prompt) ?? '',
      read<Answer[]>(context, STATE.answers) ?? [],
      read<Plan | null>(context, STATE.plan) ?? null,
      read<Base | null>(context, STATE.base) ?? null,
      read<string | null>(context, STATE.style) ?? null,
    ),
  };
};

export const createCodeBuildLoop = (deps: AgentDeps): BaseAgent =>
  new LoopAgent({
    name: AGENT.codeLoop,
    maxIterations: MAX_DRAFTS,
    subAgents: [
      llmStep(deps, {
        name: AGENT.codeDrafter,
        tier: CODE_MODEL_TIER,
        outputKey: STATE.draftRaw,
        prompt: codePrompt,
      }),
      new CodeChecker({ name: AGENT.codeChecker }, deps.compile ?? compileTool),
    ],
  });
