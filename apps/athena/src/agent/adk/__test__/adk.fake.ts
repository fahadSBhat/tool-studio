import { BaseLlm } from '@google/adk';
import type { LlmRequest, LlmResponse } from '@google/adk';
import type { ModelTier } from '../../agent.constants';
import { MeteredLlm } from '../adk.model';
import type { ModelFactory } from '../adk.model';

export type Seen = {
  tier: ModelTier;
  system: string;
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

export const fakeModels = (replies: unknown[]) => {
  const seen: Seen[] = [];
  const queue = [...replies];
  const models: ModelFactory = (tier, meter) =>
    new MeteredLlm(new FakeLlm(tier, queue, seen), meter);
  return { models, seen, queue };
};
