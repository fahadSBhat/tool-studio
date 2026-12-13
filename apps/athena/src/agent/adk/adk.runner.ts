import { InMemoryRunner } from '@google/adk';
import type { BaseAgent } from '@google/adk';
import { ADK_APP_NAME, ADK_USER_ID } from './adk.constants';

/** A model call failed (provider error, timeout). Not a bad reply, so it is never retried or repaired. */
export class AdkModelError extends Error {}

export type AdkRun = {
  /** Final session state. */
  state: Record<string, unknown>;
  trace: string[];
  /** How many times each agent produced an event, used to count repairs. */
  calls: Record<string, number>;
  durationMs: number;
};

/**
 * Runs an agent once in a fresh in-memory session and returns the final state. The API is stateless
 * (the studio holds the conversation), so nothing is kept between requests.
 */
export const runAdk = async (
  agent: BaseAgent,
  initialState: Record<string, unknown>,
  llmAgents: readonly string[],
): Promise<AdkRun> => {
  const started = Date.now();
  const runner = new InMemoryRunner({ agent, appName: ADK_APP_NAME });
  const session = await runner.sessionService.createSession({
    appName: ADK_APP_NAME,
    userId: ADK_USER_ID,
    state: initialState,
  });

  const trace: string[] = [];
  const calls: Record<string, number> = {};
  for await (const event of runner.runAsync({
    userId: ADK_USER_ID,
    sessionId: session.id,
    newMessage: { role: 'user', parts: [{ text: 'Start.' }] },
  })) {
    // ADK turns a failed model call into an event instead of throwing. Rethrow it: a provider error
    // (quota, outage, timeout) is not a bad draft, and LangGraph reports it as a failure too.
    if (event.errorCode || event.errorMessage) {
      throw new AdkModelError(event.errorMessage ?? `Model call failed (${event.errorCode})`);
    }
    const author = event.author;
    if (!author || author === 'user' || event.partial) continue;
    calls[author] = (calls[author] ?? 0) + 1;
    // LLM agents are named by agent; the non-LLM agents describe what they decided.
    const note = event.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
    trace.push(llmAgents.includes(author) ? author : note || author);
  }

  const final = await runner.sessionService.getSession({
    appName: ADK_APP_NAME,
    userId: ADK_USER_ID,
    sessionId: session.id,
  });
  return { state: final?.state ?? {}, trace, calls, durationMs: Date.now() - started };
};
