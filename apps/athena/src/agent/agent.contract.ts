import type { Issue, ToolSpec } from '@studio/daedalus';
import type { BuildRun, CodeBuildRun, CodeResult, PlanRun } from './agent.graph';
import type { PlanOutcome } from './agent.schemas';

/** The two orchestration frameworks that can run the planner and builders. */
export const AGENT_ENGINES = ['langgraph', 'adk'] as const;
export type AgentEngineId = (typeof AGENT_ENGINES)[number];
export const DEFAULT_ENGINE: AgentEngineId = 'langgraph';

/**
 * What a version's `generator` column records. LangGraph keeps the original value so existing rows stay
 * valid. Every model-built value must be in `MODEL_GENERATORS`: the daily build limit counts them.
 */
export const GENERATOR_BY_ENGINE: Record<AgentEngineId, string> = {
  langgraph: 'gemini',
  adk: 'gemini-adk',
};
export const MODEL_GENERATORS: string[] = Object.values(GENERATOR_BY_ENGINE);

/** What one run cost, reported by every engine in the same shape so runs can be compared. */
export type RunMetrics = {
  engine: AgentEngineId;
  durationMs: number;
  /** Model calls made during the run (repairs and retries included). */
  llmCalls: number;
  inputTokens: number;
  outputTokens: number;
  repairs: number;
  trace: string[];
};

export type PlanRunResult = { outcome: PlanOutcome; metrics: RunMetrics };
export type BuildRunResult = { spec: ToolSpec | null; issues: Issue[]; metrics: RunMetrics };
export type CodeRunResult = { result: CodeResult | null; issues: Issue[]; metrics: RunMetrics };

/** Both engines implement this; the HTTP layer never sees which framework ran. */
export interface AgentEngine {
  plan(input: PlanRun): Promise<PlanRunResult>;
  build(input: BuildRun): Promise<BuildRunResult>;
  buildCode(input: CodeBuildRun): Promise<CodeRunResult>;
}

export const emptyUsage = () => ({ llmCalls: 0, inputTokens: 0, outputTokens: 0 });
export type Usage = ReturnType<typeof emptyUsage>;
