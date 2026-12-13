import { BaseLlm, Gemini } from '@google/adk';
import type { BaseLlmConnection, LlmRequest, LlmResponse } from '@google/adk';
import { MODEL_TIMEOUT_MS } from '../agent.constants';
import type { ModelTier } from '../agent.constants';
import type { ModelIds } from '../agent.model';
import { emptyUsage } from '../agent.contract';
import type { Usage } from '../agent.contract';

const TEMPERATURE: Record<ModelTier, number> = { fast: 0.3, strong: 0.2 };
const MAX_OUTPUT_TOKENS = 16_384;

export const generateConfig = (tier: ModelTier) => ({
  temperature: TEMPERATURE[tier],
  maxOutputTokens: MAX_OUTPUT_TOKENS,
  responseMimeType: 'application/json',
});

export class Meter {
  readonly usage: Usage = emptyUsage();

  record(response: LlmResponse | undefined) {
    this.usage.llmCalls += 1;
    this.usage.inputTokens += response?.usageMetadata?.promptTokenCount ?? 0;
    this.usage.outputTokens += response?.usageMetadata?.candidatesTokenCount ?? 0;
  }
}

export class MeteredLlm extends BaseLlm {
  constructor(
    private readonly inner: BaseLlm,
    private readonly meter: Meter,
    private readonly timeoutMs: number = MODEL_TIMEOUT_MS,
  ) {
    super({ model: inner.model });
  }

  async *generateContentAsync(
    request: LlmRequest,
    stream?: boolean,
    abortSignal?: AbortSignal,
  ): AsyncGenerator<LlmResponse, void> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const signal = abortSignal ? AbortSignal.any([abortSignal, timeout]) : timeout;
    let last: LlmResponse | undefined;
    for await (const response of this.inner.generateContentAsync(request, stream, signal)) {
      last = response;
      yield response;
    }
    this.meter.record(last);
  }

  connect(request: LlmRequest): Promise<BaseLlmConnection> {
    return this.inner.connect(request);
  }
}

export const TRANSIENT =
  /\b(429|500|502|503|504)\b|overloaded|high demand|UNAVAILABLE|timed out|fetch failed/i;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export class RetryingLlm extends BaseLlm {
  constructor(
    private readonly inner: BaseLlm,
    private readonly delaysMs: readonly number[],
    private readonly wait: (ms: number) => Promise<unknown> = sleep,
  ) {
    super({ model: inner.model });
  }

  async *generateContentAsync(
    request: LlmRequest,
    stream?: boolean,
    abortSignal?: AbortSignal,
  ): AsyncGenerator<LlmResponse, void> {
    for (let attempt = 0; ; attempt += 1) {
      let started = false;
      try {
        for await (const response of this.inner.generateContentAsync(
          request,
          stream,
          abortSignal,
        )) {
          started = true;
          yield response;
        }
        return;
      } catch (error) {
        const delay = this.delaysMs[attempt];
        if (started || delay === undefined || !TRANSIENT.test(messageOf(error))) throw error;
        await this.wait(delay);
      }
    }
  }

  connect(request: LlmRequest): Promise<BaseLlmConnection> {
    return this.inner.connect(request);
  }
}

export const PRODUCTION_RETRY_DELAYS_MS = [1_000] as const;

export type ModelFactory = (tier: ModelTier, meter: Meter) => BaseLlm;

export const createGeminiFactory =
  (
    apiKey: string,
    ids: ModelIds,
    wrap: (model: BaseLlm) => BaseLlm = (model) =>
      new RetryingLlm(model, PRODUCTION_RETRY_DELAYS_MS),
  ): ModelFactory =>
  (tier, meter) =>
    new MeteredLlm(wrap(new Gemini({ model: ids[tier], apiKey })), meter);
