import { codeManifestSchema, scanCode, verifySpec } from '@studio/daedalus';
import type { CodeManifest, Issue, ToolSpec } from '@studio/daedalus';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { z } from 'zod';
import { CODE_MODEL_TIER, MAX_REPAIRS } from './agent.constants';
import type { ModelTier } from './agent.constants';
import { compileTool } from './agent.compile';
import type { CompileResult } from './agent.compile';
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
} from './agent.prompts';
import { STYLE_PRESETS, styleOptions } from './agent.styles';
import { intakeSchema, planSchema } from './agent.schemas';
import type { Answer, Base, Intake, Plan, PlanOutcome, Tier } from './agent.schemas';

/** Thrown when the model's reply is not usable JSON (empty, truncated, not an object). */
export class AgentJsonError extends Error {}

/** One model call that returns parsed JSON. Real calls use Gemini; tests pass a fake. */
export type JsonCaller = (input: {
  tier: ModelTier;
  system: string;
  user: string;
}) => Promise<unknown>;

/**
 * Calls the model and checks the reply against a schema. A reply that is not JSON, or does not fit the
 * schema, gets one more try before the request fails: models sometimes slip, and a retry is cheap.
 */
export const callParsed = async <S extends z.ZodType>(
  call: JsonCaller,
  input: Parameters<JsonCaller>[0],
  schema: S,
): Promise<z.output<S>> => {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return schema.parse(await call(input));
    } catch (error) {
      if (!(error instanceof AgentJsonError || error instanceof z.ZodError)) throw error;
      last = error;
    }
  }
  throw last;
};
/** Most answers kept before the agent decides on its own: about four rounds of two or three questions. */
export const MAX_ANSWERS = 10;

const STOP_PHRASE =
  /\b(build it as[ -]?is|as it is|just build( it)?|go ahead and build|your choice)\b/i;

/** True when the user wants to stop being asked: they said so, handed the choice over, or answered enough. */
export const wantsToStop = (prompt: string, answers: Answer[]): boolean => {
  if (answers.length >= MAX_ANSWERS) return true;
  const last = answers[answers.length - 1];
  return STOP_PHRASE.test(prompt) || (last ? STOP_PHRASE.test(last.answer) : false);
};

const appendTrace = (current: string[], next: string[]) => current.concat(next);

// ---------------------------------------------------------------------------
// Plan graph: understand (intake) -> (questions | unsupported | plan)
// ---------------------------------------------------------------------------

const PlanState = Annotation.Root({
  prompt: Annotation<string>(),
  answers: Annotation<Answer[]>(),
  base: Annotation<Base | null>(),
  codeEnabled: Annotation<boolean>(),
  intake: Annotation<Intake | null>(),
  tier: Annotation<Tier | null>(),
  outcome: Annotation<PlanOutcome | null>(),
  trace: Annotation<string[]>({ reducer: appendTrace, default: () => [] }),
});

export const createPlanGraph = (call: JsonCaller) =>
  new StateGraph(PlanState)
    .addNode('understand', async (state) => {
      const intake = await callParsed(
        call,
        {
          tier: 'fast',
          system: intakeSystem(state.codeEnabled),
          user: intakeUser(state.prompt, state.answers, state.base),
        },
        intakeSchema,
      );
      // Keep asking round after round until the request is clear. It stops when the user says to build
      // it as it is, hands the choice over, or after a generous cap so a chat can never loop forever.
      const asked = new Set(state.answers.map((entry) => entry.question.trim().toLowerCase()));
      let questions = wantsToStop(state.prompt, state.answers)
        ? []
        : intake.questions.filter((entry) => !asked.has(entry.question.trim().toLowerCase()));
      // Anything with its own interface gets a visual style choice, unless the user already named one.
      const fresh = !state.base || intake.scope === 'rewrite';
      if (intake.fit === 'code' && fresh && state.answers.length === 0) {
        const named = STYLE_PRESETS.some((preset) =>
          state.prompt.toLowerCase().includes(preset.name.toLowerCase()),
        );
        const styleAsked = questions.some((entry) => /style|look|feel/i.test(entry.question));
        if (!named && !styleAsked && !wantsToStop(state.prompt, state.answers)) {
          questions = [
            ...questions.slice(0, 2),
            { id: 'style', question: 'Which style should it have?', options: styleOptions() },
          ];
        }
      }
      // A greeting or plain question is answered by this one call; nothing is planned or built.
      if (intake.fit === 'chat' && !state.base && intake.reason.trim()) {
        return {
          intake,
          trace: ['understand: chat'],
          outcome: { status: 'reply', message: intake.reason.trim() } satisfies PlanOutcome,
        };
      }
      const codeOff = intake.fit === 'code' && !state.codeEnabled;
      if (intake.fit === 'unsupported' || codeOff) {
        return {
          intake,
          trace: ['understand: unsupported'],
          outcome: {
            status: 'unsupported',
            message:
              (codeOff
                ? 'Custom code tools are switched off right now, so that cannot be built.'
                : intake.reason) || 'That is not something Tool Studio can build yet.',
          } satisfies PlanOutcome,
        };
      }
      const tier: Tier = intake.fit === 'code' ? 'CODE' : 'SPEC';
      if (questions.length > 0) {
        return {
          intake,
          tier,
          trace: [`understand: ${questions.length} question(s)`],
          outcome: { status: 'questions', questions } satisfies PlanOutcome,
        };
      }
      return { intake, tier, trace: [`understand: clear (${tier})`] };
    })
    .addNode('plan', async (state) => {
      if (!state.intake) throw new Error('plan ran before understand');
      const plan: Plan = await callParsed(
        call,
        {
          tier: 'fast',
          system: planSystem(state.tier ?? 'SPEC'),
          user: planUser(state.prompt, state.answers, state.intake, state.base),
        },
        planSchema,
      );
      const tier: Tier = state.tier ?? 'SPEC';
      return { trace: ['plan'], outcome: { status: 'plan', tier, plan } satisfies PlanOutcome };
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
  base: Base | null;
  codeEnabled: boolean;
};

export const runPlanGraph = async (call: JsonCaller, input: PlanRun) => {
  const result = await createPlanGraph(call).invoke({
    ...input,
    intake: null,
    tier: null,
    outcome: null,
  });
  if (!result.outcome) throw new Error('The plan graph finished without an outcome');
  return { outcome: result.outcome, trace: result.trace };
};

// ---------------------------------------------------------------------------
// Spec build graph: build -> verify -> (repair -> verify)* -> done | failed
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

/** A reply that is not JSON becomes a null draft, which the checks report and the repair step can fix. */
const callForDraft = async (
  call: JsonCaller,
  system: string,
  user: string,
  tier: ModelTier = 'strong',
): Promise<unknown> => {
  try {
    return await call({ tier, system, user });
  } catch (error) {
    if (error instanceof AgentJsonError) return null;
    throw error;
  }
};

export const createBuildGraph = (call: JsonCaller) =>
  new StateGraph(BuildState)
    .addNode('build', async (state) => ({
      draft: await callForDraft(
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
      draft: await callForDraft(call, REPAIR_SYSTEM, repairUser(state.draft, state.issues)),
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

// ---------------------------------------------------------------------------
// Code build graph: build_code -> check (manifest, scan, compile) -> repair loop
// ---------------------------------------------------------------------------

export type CodeResult = { manifest: CodeManifest; source: string; compiled: string };
type CodeDraft = { manifest: unknown; source: unknown };

const CodeBuildState = Annotation.Root({
  prompt: Annotation<string>(),
  answers: Annotation<Answer[]>(),
  plan: Annotation<Plan | null>(),
  base: Annotation<Base | null>(),
  draft: Annotation<CodeDraft | null>(),
  result: Annotation<CodeResult | null>(),
  issues: Annotation<Issue[]>(),
  repairs: Annotation<number>(),
  trace: Annotation<string[]>({ reducer: appendTrace, default: () => [] }),
});

const asDraft = (value: unknown): CodeDraft | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? { manifest: (value as CodeDraft).manifest, source: (value as CodeDraft).source }
    : null;

/** Runs every check on a draft and returns either the finished tool or the problems to repair. */
export const checkCodeDraft = async (
  draft: CodeDraft | null,
  compile: (source: string) => Promise<CompileResult>,
): Promise<{ result: CodeResult | null; issues: Issue[] }> => {
  if (!draft) {
    return {
      result: null,
      issues: [
        {
          code: 'E_CODE_DRAFT',
          path: '',
          message: 'Reply with a JSON object that has "manifest" and "source".',
        },
      ],
    };
  }
  const issues: Issue[] = [];
  const manifest = codeManifestSchema.safeParse(draft.manifest);
  if (!manifest.success) {
    issues.push(
      ...manifest.error.issues.map((issue) => ({
        code: 'E_MANIFEST',
        path: `manifest.${issue.path.join('.')}`,
        message: issue.message,
      })),
    );
  }
  if (typeof draft.source !== 'string') {
    issues.push({
      code: 'E_CODE_DRAFT',
      path: 'source',
      message: '"source" must be the whole TSX file as a string.',
    });
  }
  if (typeof draft.source !== 'string' || !manifest.success) return { result: null, issues };

  issues.push(...scanCode(draft.source, manifest.data));
  if (issues.length > 0) return { result: null, issues };

  const compiled = await compile(draft.source);
  if (!compiled.ok) return { result: null, issues: compiled.issues };
  return {
    result: { manifest: manifest.data, source: draft.source, compiled: compiled.js },
    issues: [],
  };
};

export const createCodeBuildGraph = (
  call: JsonCaller,
  compile: (source: string) => Promise<CompileResult> = compileTool,
) =>
  new StateGraph(CodeBuildState)
    .addNode('build_code', async (state) => ({
      draft: asDraft(
        await callForDraft(
          call,
          CODE_BUILD_SYSTEM,
          codeBuildUser(state.prompt, state.answers, state.plan, state.base),
          CODE_MODEL_TIER,
        ),
      ),
      trace: ['build_code'],
    }))
    .addNode('check', async (state) => {
      const { result, issues } = await checkCodeDraft(state.draft, compile);
      return {
        result,
        issues,
        trace: [result ? 'check: ok' : `check: ${issues.length} issue(s)`],
      };
    })
    .addNode('repair_code', async (state) => ({
      draft: asDraft(
        await callForDraft(
          call,
          CODE_REPAIR_SYSTEM,
          codeRepairUser(state.draft, state.issues),
          CODE_MODEL_TIER,
        ),
      ),
      repairs: state.repairs + 1,
      trace: [`repair ${state.repairs + 1}`],
    }))
    .addEdge(START, 'build_code')
    .addEdge('build_code', 'check')
    .addConditionalEdges(
      'check',
      (state) => (state.result ? 'done' : state.repairs < MAX_REPAIRS ? 'repair' : 'done'),
      { done: END, repair: 'repair_code' },
    )
    .addEdge('repair_code', 'check')
    .compile();

export type CodeBuildRun = {
  prompt: string;
  answers: Answer[];
  plan: Plan | null;
  base: Base | null;
};

export const runCodeBuildGraph = async (
  call: JsonCaller,
  input: CodeBuildRun,
  compile?: (source: string) => Promise<CompileResult>,
) => {
  const result = await createCodeBuildGraph(call, compile).invoke({
    ...input,
    draft: null,
    result: null,
    issues: [],
    repairs: 0,
  });
  return {
    result: result.result,
    issues: result.issues,
    repairs: result.repairs,
    trace: result.trace,
  };
};
