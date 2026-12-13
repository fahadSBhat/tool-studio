import { HttpException } from '@nestjs/common';
import { AGENT_ENGINES } from '../agent/agent.contract';
import type { AgentEngineId, RunMetrics } from '../agent/agent.contract';

/** What one engine did with a request: a result, or why it failed (and what the attempt cost, if known). */
export type EngineOutcome<T> =
  | { engine: AgentEngineId; ok: true; value: T }
  | { engine: AgentEngineId; ok: false; error: unknown; message: string; metrics?: RunMetrics };

const GENERIC_FAILURE = 'The build failed. Try again.';

/** The text to show for a failed engine: the API's own message, never a raw provider error. */
export const failureMessage = (error: unknown): string =>
  error instanceof HttpException ? error.message : GENERIC_FAILURE;

/** A failed build (422) still reports what the attempt cost; this reads it back out of the response. */
export const failureMetrics = (error: unknown): RunMetrics | undefined => {
  if (!(error instanceof HttpException)) return undefined;
  const body = error.getResponse();
  if (typeof body !== 'object' || body === null || !('metrics' in body)) return undefined;
  const metrics = (body as { metrics?: unknown }).metrics;
  return typeof metrics === 'object' && metrics !== null ? (metrics as RunMetrics) : undefined;
};

/**
 * Runs the same work on every engine at once, from the same input, so the results can be compared.
 * One engine failing never hides the other's result: each outcome is reported on its own.
 */
export const settleEngines = async <T>(
  run: (engine: AgentEngineId) => Promise<T>,
  engines: readonly AgentEngineId[] = AGENT_ENGINES,
): Promise<EngineOutcome<T>[]> =>
  Promise.all(
    engines.map(async (engine): Promise<EngineOutcome<T>> => {
      try {
        return { engine, ok: true, value: await run(engine) };
      } catch (error) {
        return {
          engine,
          ok: false,
          error,
          message: failureMessage(error),
          metrics: failureMetrics(error),
        };
      }
    }),
  );

export const succeeded = <T>(
  outcomes: EngineOutcome<T>[],
): Extract<EngineOutcome<T>, { ok: true }>[] =>
  outcomes.filter((outcome): outcome is Extract<EngineOutcome<T>, { ok: true }> => outcome.ok);

/** The first failure, so a comparison where every engine failed answers like a single failed build. */
export const firstFailure = <T>(outcomes: EngineOutcome<T>[]): unknown =>
  outcomes.find((outcome) => !outcome.ok)?.error ?? new Error(GENERIC_FAILURE);
