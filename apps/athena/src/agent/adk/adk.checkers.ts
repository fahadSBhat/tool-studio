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
  delta: Record<string, unknown>;
  escalate?: boolean;
  note: string;
};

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

export class PlanGate extends StepAgent {
  protected step(state: State): StepResult {
    const intakeResult = intakeSchema.safeParse(state[STATE.intake]);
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
