import { AdkEngine } from '../agent/adk/adk.engine';
import { RetryingLlm, TRANSIENT, createGeminiFactory } from '../agent/adk/adk.model';
import { AGENT_CALLER_RETRY } from '../agent/agent.constants';
import { AGENT_ENGINES } from '../agent/agent.contract';
import type { AgentEngine, AgentEngineId } from '../agent/agent.contract';
import type { JsonCaller } from '../agent/agent.graph';
import { LangGraphEngine } from '../agent/agent.langgraph';
import { createGeminiCaller } from '../agent/agent.model';
import type { ModelIds } from '../agent/agent.model';

export { RetryingLlm, TRANSIENT };

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Retries a model call a few times when Google answers with a rate limit or a busy error. */
export const withRetry =
  (call: JsonCaller): JsonCaller =>
  async (input) => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await call(input);
      } catch (error) {
        const delay = AGENT_CALLER_RETRY.delaysMs[attempt];
        if (delay === undefined || !TRANSIENT.test(messageOf(error))) throw error;
        await sleep(delay);
      }
    }
  };

export const parseEngines = (flag: string | undefined): AgentEngineId[] => {
  if (flag === undefined) return ['langgraph'];
  if (flag === 'both') return [...AGENT_ENGINES];
  if ((AGENT_ENGINES as readonly string[]).includes(flag)) return [flag as AgentEngineId];
  throw new Error(`--engine must be one of ${[...AGENT_ENGINES, 'both'].join(', ')}`);
};

/** The real engines on Gemini, with the evals' retry policy. */
export const makeEngine = (id: AgentEngineId, apiKey: string, models: ModelIds): AgentEngine =>
  id === 'adk'
    ? new AdkEngine(
        createGeminiFactory(
          apiKey,
          models,
          (model) => new RetryingLlm(model, AGENT_CALLER_RETRY.delaysMs),
        ),
      )
    : new LangGraphEngine((onUsage) =>
        Promise.resolve(withRetry(createGeminiCaller(apiKey, models, onUsage))),
      );
