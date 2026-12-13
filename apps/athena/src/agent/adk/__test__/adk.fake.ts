import { BaseLlm } from '@google/adk';
import type { LlmRequest, LlmResponse } from '@google/adk';
import type { ModelTier } from '../../agent.constants';
import { MeteredLlm } from '../adk.model';
import type { ModelFactory } from '../adk.model';

/** What the fake model was asked, for assertions. */
export type Seen = {
  tier: ModelTier;
  /** The prompt as the agent defined it. */
  system: string;
  /** Text ADK adds in front of every system prompt. */
  frameworkText: string;
  contents: string[];
  config: LlmRequest['config'];
};

const IDENTITY = /^You are an agent\. Your internal name is "[^"]+"\.\n\n/;

const textOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  const parts = (value as { parts?: { text?: string }[] } | undefined)?.parts;
  return parts?.map((part) => part.text ?? '').join('') ?? '';
};

/** Replies come from a queue; a string is sent as is, anything else as JSON, an Error is thrown. */
class FakeLlm extends BaseLlm {
  constructor(
    private readonly tier: ModelTier,
    private readonly queue: unknown[],
    private readonly seen: Seen[],
  ) {
    super({ model: `fake-${tier}` });
  }

  async *generateContentAsync(request: LlmRequest): AsyncGenerator<LlmResponse, void> {
    const system = textOf(request.config?.systemInstruction);
    this.seen.push({
      tier: this.tier,
      system: system.replace(IDENTITY, ''),
      frameworkText: IDENTITY.exec(system)?.[0] ?? '',
      contents: request.contents.map((content) => textOf(content)),
      config: request.config,
    });
    const next = this.queue.shift();
    if (next instanceof Error) throw next;
    yield {
      content: {
        role: 'model',
        parts: [{ text: typeof next === 'string' ? next : JSON.stringify(next) }],
      },
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
    };
  }

  connect(): never {
    throw new Error('not used');
  }
}

/** ADK models that answer from a queue, with the same timeout and counting as the real ones. */
export const fakeModels = (replies: unknown[]) => {
  const seen: Seen[] = [];
  const queue = [...replies];
  const models: ModelFactory = (tier, meter) =>
    new MeteredLlm(new FakeLlm(tier, queue, seen), meter);
  return { models, seen, queue };
};
