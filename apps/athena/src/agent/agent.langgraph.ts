import { emptyUsage } from './agent.contract';
import type {
  AgentEngine,
  BuildRunResult,
  CodeRunResult,
  PlanRunResult,
  RunMetrics,
  Usage,
} from './agent.contract';
import { runBuildGraph, runCodeBuildGraph, runPlanGraph } from './agent.graph';
import type { BuildRun, CodeBuildRun, JsonCaller, PlanRun } from './agent.graph';
import type { UsageListener } from './agent.model';

/** The planner and builders on LangGraph: the existing graphs, reporting the same metrics as ADK. */
export class LangGraphEngine implements AgentEngine {
  constructor(private readonly makeCaller: (onUsage: UsageListener) => Promise<JsonCaller>) {}

  /** A model caller that counts its calls and tokens into `usage`. */
  private async measured() {
    const usage: Usage = emptyUsage();
    const caller = await this.makeCaller(({ input, output }) => {
      usage.inputTokens += input;
      usage.outputTokens += output;
    });
    const call: JsonCaller = (request) => {
      usage.llmCalls += 1;
      return caller(request);
    };
    return { call, usage, started: Date.now() };
  }

  private metrics(
    run: { usage: Usage; started: number },
    repairs: number,
    trace: string[],
  ): RunMetrics {
    return {
      engine: 'langgraph',
      durationMs: Date.now() - run.started,
      ...run.usage,
      repairs,
      trace,
    };
  }

  async plan(input: PlanRun): Promise<PlanRunResult> {
    const run = await this.measured();
    const { outcome, trace } = await runPlanGraph(run.call, input);
    return { outcome, metrics: this.metrics(run, 0, trace) };
  }

  async build(input: BuildRun): Promise<BuildRunResult> {
    const run = await this.measured();
    const { spec, issues, repairs, trace } = await runBuildGraph(run.call, input);
    return { spec, issues, metrics: this.metrics(run, repairs, trace) };
  }

  async buildCode(input: CodeBuildRun): Promise<CodeRunResult> {
    const run = await this.measured();
    const { result, issues, repairs, trace } = await runCodeBuildGraph(run.call, input);
    return { result, issues, metrics: this.metrics(run, repairs, trace) };
  }
}
