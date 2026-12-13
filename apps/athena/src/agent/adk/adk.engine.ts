import type { Issue, ToolSpec } from '@studio/daedalus';
import type { AgentEngine, BuildRunResult, CodeRunResult, PlanRunResult } from '../agent.contract';
import type { CompileResult } from '../agent.compile';
import type { BuildRun, CodeBuildRun, CodeResult, PlanRun } from '../agent.graph';
import { AgentJsonError } from '../agent.graph';
import type { PlanOutcome } from '../agent.schemas';
import { createCodeBuildLoop, createPlanPipeline, createSpecBuildLoop } from './adk.agents';
import type { AgentDeps } from './adk.agents';
import { AGENT, STATE } from './adk.constants';
import { Meter } from './adk.model';
import type { ModelFactory } from './adk.model';
import { runAdk } from './adk.runner';
import type { AdkRun } from './adk.runner';

const LLM_AGENTS = [AGENT.intake, AGENT.planner, AGENT.specDrafter, AGENT.codeDrafter] as const;

/** The planner and builders on Google ADK. Same prompts, models and checks as the LangGraph engine. */
export class AdkEngine implements AgentEngine {
  constructor(
    private readonly models: ModelFactory,
    private readonly compile?: (source: string) => Promise<CompileResult>,
  ) {}

  private deps(meter: Meter): AgentDeps {
    return { model: (tier) => this.models(tier, meter), compile: this.compile };
  }

  private metrics(run: AdkRun, meter: Meter, repairs: number) {
    return {
      engine: 'adk' as const,
      durationMs: run.durationMs,
      ...meter.usage,
      repairs,
      trace: run.trace,
    };
  }

  async plan(input: PlanRun): Promise<PlanRunResult> {
    const meter = new Meter();
    const run = await runAdk(
      createPlanPipeline(this.deps(meter)),
      {
        [STATE.prompt]: input.prompt,
        [STATE.answers]: input.answers,
        [STATE.base]: input.base,
        [STATE.codeEnabled]: input.codeEnabled,
        [STATE.style]: input.style ?? null,
      },
      LLM_AGENTS,
    );
    const outcome = run.state[STATE.outcome] as PlanOutcome | undefined;
    if (!outcome) {
      if (run.state[STATE.parseFailed]) {
        throw new AgentJsonError('The model reply was not usable');
      }
      throw new Error('The plan pipeline finished without an outcome');
    }
    return { outcome, metrics: this.metrics(run, meter, 0) };
  }

  async build(input: BuildRun): Promise<BuildRunResult> {
    const meter = new Meter();
    const run = await runAdk(
      createSpecBuildLoop(this.deps(meter)),
      {
        [STATE.prompt]: input.prompt,
        [STATE.answers]: input.answers,
        [STATE.plan]: input.plan,
        [STATE.base]: input.base,
        [STATE.issues]: [],
      },
      LLM_AGENTS,
    );
    return {
      spec: (run.state[STATE.spec] as ToolSpec | null | undefined) ?? null,
      issues: (run.state[STATE.issues] as Issue[] | undefined) ?? [],
      metrics: this.metrics(run, meter, Math.max(0, (run.calls[AGENT.specDrafter] ?? 1) - 1)),
    };
  }

  async buildCode(input: CodeBuildRun): Promise<CodeRunResult> {
    const meter = new Meter();
    const run = await runAdk(
      createCodeBuildLoop(this.deps(meter)),
      {
        [STATE.prompt]: input.prompt,
        [STATE.answers]: input.answers,
        [STATE.plan]: input.plan,
        [STATE.base]: input.base,
        [STATE.style]: input.style ?? null,
        [STATE.issues]: [],
      },
      LLM_AGENTS,
    );
    return {
      result: (run.state[STATE.result] as CodeResult | null | undefined) ?? null,
      issues: (run.state[STATE.issues] as Issue[] | undefined) ?? [],
      metrics: this.metrics(run, meter, Math.max(0, (run.calls[AGENT.codeDrafter] ?? 1) - 1)),
    };
  }
}
