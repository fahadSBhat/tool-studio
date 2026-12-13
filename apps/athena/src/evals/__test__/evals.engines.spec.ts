import { BaseLlm } from '@google/adk';
import type { LlmRequest, LlmResponse } from '@google/adk';
import { describe, expect, it, vi } from 'vitest';
import { PRODUCTION_RETRY_DELAYS_MS, RetryingLlm } from '../../agent/adk/adk.model';
import { parseEngines, withRetry } from '../evals.engines';

/** A model whose successive calls behave as scripted: an Error is thrown, anything else is the reply. */
class ScriptedLlm extends BaseLlm {
  calls = 0;

  constructor(private readonly script: (Error | 'ok' | 'partial-then-fail')[]) {
    super({ model: 'scripted' });
  }

  async *generateContentAsync(): AsyncGenerator<LlmResponse, void> {
    const step = this.script[this.calls] ?? 'ok';
    this.calls += 1;
    if (step instanceof Error) throw step;
    yield { content: { role: 'model', parts: [{ text: 'hello' }] } };
    if (step === 'partial-then-fail') throw new Error('503 after output');
  }

  connect(): never {
    throw new Error('not used');
  }
}

const drain = async (model: BaseLlm) => {
  const out: LlmResponse[] = [];
  for await (const response of model.generateContentAsync({} as LlmRequest)) out.push(response);
  return out;
};

describe('parseEngines', () => {
  it('defaults to LangGraph so the old command behaves as before', () => {
    expect(parseEngines(undefined)).toEqual(['langgraph']);
  });

  it('accepts one engine or both', () => {
    expect(parseEngines('adk')).toEqual(['adk']);
    expect(parseEngines('both')).toEqual(['langgraph', 'adk']);
  });

  it('rejects anything else', () => {
    expect(() => parseEngines('crew')).toThrow(/--engine must be one of/);
  });
});

describe('production retry', () => {
  it("retries once after a second, like LangGraph's client", () => {
    expect(PRODUCTION_RETRY_DELAYS_MS).toEqual([1000]);
  });
});

describe('RetryingLlm', () => {
  const wait = vi.fn(() => Promise.resolve());

  it('retries a busy error and returns the reply', async () => {
    wait.mockClear();
    const inner = new ScriptedLlm([new Error('503 UNAVAILABLE'), 'ok']);

    const responses = await drain(new RetryingLlm(inner, [5, 10], wait));

    expect(responses).toHaveLength(1);
    expect(inner.calls).toBe(2);
    expect(wait).toHaveBeenCalledWith(5);
  });

  it('gives up after the last delay', async () => {
    const inner = new ScriptedLlm([new Error('429'), new Error('429'), new Error('429')]);

    await expect(drain(new RetryingLlm(inner, [1, 1], wait))).rejects.toThrow('429');
    expect(inner.calls).toBe(3);
  });

  it('does not retry an error that is not transient', async () => {
    const inner = new ScriptedLlm([new Error('API key not valid')]);

    await expect(drain(new RetryingLlm(inner, [1, 1], wait))).rejects.toThrow('API key not valid');
    expect(inner.calls).toBe(1);
  });

  it('never replays a call that already produced output', async () => {
    const inner = new ScriptedLlm(['partial-then-fail']);

    await expect(drain(new RetryingLlm(inner, [1, 1], wait))).rejects.toThrow('503 after output');
    expect(inner.calls).toBe(1);
  });
});

describe('withRetry', () => {
  it('passes through a good reply untouched', async () => {
    const call = vi.fn(() => Promise.resolve({ ok: true }));

    await expect(withRetry(call)({ tier: 'fast', system: 's', user: 'u' })).resolves.toEqual({
      ok: true,
    });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('does not retry an error that is not transient', async () => {
    const call = vi.fn(() => Promise.reject(new Error('bad request')));

    await expect(withRetry(call)({ tier: 'fast', system: 's', user: 'u' })).rejects.toThrow(
      'bad request',
    );
    expect(call).toHaveBeenCalledTimes(1);
  });
});
