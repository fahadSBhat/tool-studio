import { verifySpec } from '@studio/daedalus';
import type { Issue, ToolSpec } from '@studio/daedalus';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { MAX_REPAIRS } from './agent.constants';
import type { ModelTier } from './agent.constants';
import {
  BUILD_SYSTEM,
  INTAKE_SYSTEM,
  PLAN_SYSTEM,
  REPAIR_SYSTEM,
  buildUser,
  intakeUser,
  planUser,
  repairUser,
} from './agent.prompts';
import { intakeSchema, planSchema } from './agent.schemas';
import type { Answer, Intake, Plan, PlanOutcome } from './agent.schemas';

/** Thrown when the model's reply is not usable JSON (empty, truncated, not an object). */
export class AgentJsonError extends Error {}

/** One model call that returns parsed JSON. Real calls use Gemini; tests pass a fake. */
export type JsonCaller = (input: {
  tier: ModelTier;
  system: string;
  user: string;
}) => Promise<unknown>;

const appendTrace = (current: string[], next: string[]) => current.concat(next);

// ---------------------------------------------------------------------------
// Plan graph: understand (intake) -> (questions | unsupported | plan)
// ---------------------------------------------------------------------------

const PlanState = Annotation.Root({
  prompt: Annotation<string>(),
  answers: Annotation<Answer[]>(),
  base: Annotation<ToolSpec | null>(),
  intake: Annotation<Intake | null>(),
  outcome: Annotation<PlanOutcome | null>(),
  trace: Annotation<string[]>({ reducer: appendTrace, default: () => [] }),
});

export const createPlanGraph = (call: JsonCaller) =>
  new StateGraph(PlanState)
    .addNode('understand', async (state) => {
      const intake = intakeSchema.parse(
        await call({
          tier: 'fast',
          system: INTAKE_SYSTEM,
          user: intakeUser(state.prompt, state.answers, state.base),
        }),
      );
      // One round of questions at most: once the user has answered, the agent decides.
      const questions = state.answers.length > 0 ? [] : intake.questions;
      if (intake.fit === 'unsupported') {
        return {
          intake,
          trace: ['intake: unsupported'],
          outcome: {
            status: 'unsupported',
            message:
              intake.reason || 'That is not something a simple form-and-result tool can do yet.',
          } satisfies PlanOutcome,
        };
      }
      if (questions.length > 0) {
        return {
          intake,
          trace: [`intake: ${questions.length} question(s)`],
          outcome: { status: 'questions', questions } satisfies PlanOutcome,
        };
      }
      return { intake, trace: ['intake: clear'] };
    })
    .addNode('plan', async (state) => {
      if (!state.intake) throw new Error('plan ran before intake');
      const plan: Plan = planSchema.parse(
        await call({
          tier: 'fast',
          system: PLAN_SYSTEM,
          user: planUser(state.prompt, state.answers, state.intake, state.base),
        }),
      );
      return { trace: ['plan'], outcome: { status: 'plan', plan } satisfies PlanOutcome };
    })
    .addEdge(START, 'understand')
    .addConditionalEdges('understand', (state) => (state.outcome ? 'done' : 'plan'), {
      done: END,
      plan: 'plan',
    })
    .addEdge('plan', END)
    .compile();

export type PlanRun = {
  prompt: string;
  answers: Answer[];
  base: ToolSpec | null;
};

export const runPlanGraph = async (call: JsonCaller, input: PlanRun) => {
  const result = await createPlanGraph(call).invoke({ ...input, intake: null, outcome: null });
  if (!result.outcome) throw new Error('The plan graph finished without an outcome');
  return { outcome: result.outcome, trace: result.trace };
};

// ---------------------------------------------------------------------------
// Build graph: build -> verify -> (repair -> verify)* -> done | failed
// ---------------------------------------------------------------------------

const BuildState = Annotation.Root({
  prompt: Annotation<string>(),
  answers: Annotation<Answer[]>(),
  plan: Annotation<Plan | null>(),
  base: Annotation<ToolSpec | null>(),
  draft: Annotation<unknown>(),
  spec: Annotation<ToolSpec | null>(),
  issues: Annotation<Issue[]>(),
  repairs: Annotation<number>(),
  trace: Annotation<string[]>({ reducer: appendTrace, default: () => [] }),
});

/** A reply that is not JSON becomes a null draft, which the verifier reports and the repair step can fix. */
const callForSpec = async (call: JsonCaller, system: string, user: string): Promise<unknown> => {
  try {
    return await call({ tier: 'strong', system, user });
  } catch (error) {
    if (error instanceof AgentJsonError) return null;
    throw error;
  }
};

export const createBuildGraph = (call: JsonCaller) =>
  new StateGraph(BuildState)
    .addNode('build', async (state) => ({
      draft: await callForSpec(
        call,
        BUILD_SYSTEM,
        buildUser(state.prompt, state.answers, state.plan, state.base),
      ),
      trace: ['build'],
    }))
    .addNode('verify', (state) => {
      const result = verifySpec(state.draft);
      return {
        spec: result.spec,
        issues: result.issues,
        trace: [result.ok ? 'verify: ok' : `verify: ${result.issues.length} issue(s)`],
      };
    })
    .addNode('repair', async (state) => ({
      draft: await callForSpec(call, REPAIR_SYSTEM, repairUser(state.draft, state.issues)),
      repairs: state.repairs + 1,
      trace: [`repair ${state.repairs + 1}`],
    }))
    .addEdge(START, 'build')
    .addEdge('build', 'verify')
    .addConditionalEdges(
      'verify',
      (state) => (state.spec ? 'done' : state.repairs < MAX_REPAIRS ? 'repair' : 'done'),
      { done: END, repair: 'repair' },
    )
    .addEdge('repair', 'verify')
    .compile();

export type BuildRun = {
  prompt: string;
  answers: Answer[];
  plan: Plan | null;
  base: ToolSpec | null;
};

export const runBuildGraph = async (call: JsonCaller, input: BuildRun) => {
  const result = await createBuildGraph(call).invoke({
    ...input,
    draft: null,
    spec: null,
    issues: [],
    repairs: 0,
  });
  return {
    spec: result.spec,
    issues: result.issues,
    repairs: result.repairs,
    trace: result.trace,
  };
};
