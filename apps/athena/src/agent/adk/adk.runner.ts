import { InMemoryRunner } from '@google/adk';
import type { BaseAgent } from '@google/adk';
import { ADK_APP_NAME, ADK_USER_ID } from './adk.constants';

export class AdkModelError extends Error {}

export type AdkRun = {
  state: Record<string, unknown>;
  trace: string[];
  calls: Record<string, number>;
  durationMs: number;
};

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
    if (event.errorCode || event.errorMessage) {
      throw new AdkModelError(event.errorMessage ?? `Model call failed (${event.errorCode})`);
    }
    const author = event.author;
    if (!author || author === 'user' || event.partial) continue;
    calls[author] = (calls[author] ?? 0) + 1;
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
