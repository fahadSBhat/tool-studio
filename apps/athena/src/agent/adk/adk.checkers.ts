import { verifySpec } from '@studio/daedalus';
import type { Issue } from '@studio/daedalus';
import { BaseAgent, createEvent, createEventActions } from '@google/adk';
import type { Event, InvocationContext } from '@google/adk';
import { AgentJsonError, asDraft, checkCodeDraft } from '../agent.graph';
import type { CodeDraft } from '../agent.graph';
import type { CompileResult } from '../agent.compile';
import { compileTool } from '../agent.compile';
import { parseJsonReply } from '../agent.model';
import { decideIntake } from '../agent.rules';
import { intakeSchema, planSchema } from '../agent.schemas';
import type { Answer, Base, Tier } from '../agent.schemas';
import type { StyleName } from '../agent.styles';
import { AGENT, STATE } from './adk.constants';

type State = Readonly<Record<string, unknown>>;

export type StepResult = {
  /** Written to session state. */
  delta: Record<string, unknown>;
  /** Ends the surrounding LoopAgent. */
  escalate?: boolean;
  /** Short text for the run trace. */
  note: string;
};

/**
 * An agent that makes no model call. Everything the framework adds to an LLM agent (history, tools,
 * routing) is skipped: it reads session state, decides, and writes state back through one event.
 */
export abstract class StepAgent extends BaseAgent {
  protected abstract step(state: State): Promise<StepResult> | StepResult;

  protected async *runAsyncImpl(context: InvocationContext): AsyncGenerator<Event, void, void> {
    const result = await this.step(context.session.state);
    yield createEvent({
      invocationId: context.invocationId,
      author: this.name,
      branch: context.branch,
      content: { role: 'model', parts: [{ text: result.note }] },
      actions: createEventActions({ stateDelta: result.delta, escalate: result.escalate }),
    });
  }

  // eslint-disable-next-line require-yield
  protected async *runLiveImpl(): AsyncGenerator<Event, void, void> {
    throw new Error('Live mode is not supported');
  }
}

const rawText = (state: State, key: string): string => {
  const value = state[key];
  return typeof value === 'string' ? value : '';
};

/** A reply that is not a JSON object becomes `null`, which the checks report and a repair can fix. */
export const parseDraft = (text: string): unknown => {
  try {
    return parseJsonReply(text);
  } catch (error) {
    if (error instanceof AgentJsonError) return null;
    throw error;
  }
};

const E_DRAFT_UNREADABLE: Issue = {
  code: 'E_CODE_DRAFT',
  path: '',
  message: 'Reply with a JSON object.',
};

/** Parses the intake reply. Failing leaves the loop to ask the model once more, like `callParsed`. */
export class IntakeParser extends StepAgent {
  protected step(state: State): StepResult {
    try {
      const intake = intakeSchema.parse(parseJsonReply(rawText(state, STATE.intakeRaw)));
      return { delta: { [STATE.intake]: intake }, escalate: true, note: 'intake: parsed' };
    } catch {
      return { delta: { [STATE.intake]: null }, note: 'intake: unusable reply' };
    }
  }
}

/** The deterministic rules from `decideIntake`: questions, unsupported, or carry on to the planner. */
export class PlanGate extends StepAgent {
  protected step(state: State): StepResult {
    const intakeResult = intakeSchema.safeParse(state[STATE.intake]);
    // Two unusable replies in a row: stop the run, the engine reports a bad answer from the model.
    if (!intakeResult.success) {
      return { delta: { [STATE.parseFailed]: true }, note: 'gate: no usable intake' };
    }
    const decision = decideIntake({
      intake: intakeResult.data,
      prompt: typeof state[STATE.prompt] === 'string' ? (state[STATE.prompt] as string) : '',
      answers: (state[STATE.answers] as Answer[] | undefined) ?? [],
      base: (state[STATE.base] as Base | null | undefined) ?? null,
      codeEnabled: state[STATE.codeEnabled] === true,
      style: (state[STATE.style] as StyleName | null | undefined) ?? null,
    });
    return {
      delta: {
        ...(decision.tier ? { [STATE.tier]: decision.tier } : {}),
        ...(decision.outcome ? { [STATE.outcome]: decision.outcome } : {}),
      },
      note: decision.trace,
    };
  }
}

/** Parses the plan card and turns it into the final outcome. */
export class PlanParser extends StepAgent {
  protected step(state: State): StepResult {
    const parsed = (() => {
      try {
        return planSchema.safeParse(parseJsonReply(rawText(state, STATE.planRaw)));
      } catch {
        return null;
      }
    })();
    if (!parsed?.success) {
      return { delta: { [STATE.parseFailed]: true }, note: 'plan: unusable reply' };
    }
    const tier = (state[STATE.tier] as Tier | undefined) ?? 'SPEC';
    return {
      delta: {
        [STATE.outcome]: { status: 'plan', tier, plan: parsed.data },
        [STATE.parseFailed]: false,
      },
      escalate: true,
      note: 'plan: parsed',
    };
  }
}

/** Runs the daedalus verifier on the spec draft. The model never decides what is accepted. */
export class SpecVerifier extends StepAgent {
  protected step(state: State): StepResult {
    const draft = parseDraft(rawText(state, STATE.draftRaw));
    const result = verifySpec(draft);
    if (result.ok) {
      return {
        delta: { [STATE.draft]: draft, [STATE.spec]: result.spec, [STATE.issues]: [] },
        escalate: true,
        note: 'verify: ok',
      };
    }
    return {
      delta: { [STATE.draft]: draft, [STATE.spec]: null, [STATE.issues]: result.issues },
      note: `verify: ${result.issues.length} issue(s)`,
    };
  }
}

/** Runs the manifest, scan and compile checks on the code draft. */
export class CodeChecker extends StepAgent {
  constructor(
    config: ConstructorParameters<typeof BaseAgent>[0],
    private readonly compile: (source: string) => Promise<CompileResult> = compileTool,
  ) {
    super(config);
  }

  protected async step(state: State): Promise<StepResult> {
    const draft: CodeDraft | null = asDraft(parseDraft(rawText(state, STATE.draftRaw)));
    const { result, issues } = await checkCodeDraft(draft, this.compile);
    if (result) {
      return {
        delta: { [STATE.draft]: draft, [STATE.result]: result, [STATE.issues]: [] },
        escalate: true,
        note: 'check: ok',
      };
    }
    return {
      delta: {
        [STATE.draft]: draft,
        [STATE.result]: null,
        [STATE.issues]: issues.length > 0 ? issues : [E_DRAFT_UNREADABLE],
      },
      note: `check: ${issues.length} issue(s)`,
    };
  }
}

export const checkerNames = AGENT;
