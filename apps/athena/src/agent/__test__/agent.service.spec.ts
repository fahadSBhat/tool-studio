import { EXAMPLE_SPECS } from '@studio/daedalus';
import {
  BadGatewayException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AgentJsonError } from '../agent.graph';
import type { JsonCaller } from '../agent.graph';
import { parseJsonReply } from '../agent.model';
import { AgentService, redactKeys } from '../agent.service';

const loan = EXAMPLE_SPECS.find((entry) => entry.id === 'loan-emi')!.spec;

const makeService = (options: {
  ai?: { apiKey?: string; model?: string };
  models?: unknown;
  caller?: JsonCaller;
}) => {
  const config = {
    get: vi.fn((key: string) => (key === 'ai.apiKey' ? options.ai?.apiKey : options.ai?.model)),
  };
  const settings = {
    findValuesByKeys: vi.fn(() =>
      Promise.resolve(options.models === undefined ? {} : { 'ai.models': options.models }),
    ),
  };
  return new AgentService(config as never, settings as never, options.caller);
};

const buildInput = { prompt: 'loan', answers: [], plan: null, base: null };

describe('AgentService', () => {
  it('is unavailable without an API key', async () => {
    const service = makeService({});

    await expect(service.plan({ prompt: 'loan', answers: [], base: null })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('is unavailable with a key but no configured model', async () => {
    const service = makeService({ ai: { apiKey: 'k' } });

    await expect(service.build(buildInput)).rejects.toThrow(/not configured/);
  });

  it('returns the verified spec from the graph', async () => {
    const service = makeService({ caller: () => Promise.resolve(loan) });

    const result = await service.build(buildInput);

    expect(result.spec.title).toBe(loan.title);
    expect(result.trace).toContain('verify: ok');
  });

  it('answers 422 with the verifier issues when no valid spec comes out', async () => {
    const service = makeService({ caller: () => Promise.resolve({ v: 2 }) });

    const error = await service.build(buildInput).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
      issues: expect.any(Array),
    });
  });

  it('hides provider details behind a generic bad gateway message', async () => {
    const service = makeService({
      caller: () => Promise.reject(new Error('quota exceeded for key AQ.secret')),
    });

    const error = await service.build(buildInput).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BadGatewayException);
    expect((error as Error).message).not.toContain('AQ.secret');
  });

  it('maps an unusable model answer to a bad gateway', async () => {
    const service = makeService({ caller: () => Promise.resolve({ understood: 1, fit: 'x' }) });

    await expect(service.plan({ prompt: 'loan', answers: [], base: null })).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });
});

describe('redactKeys', () => {
  it('removes AI Studio and Vertex style keys from text', () => {
    const text = 'bad key AQ.FAKEKEYFORTESTSONLY1234 and AIzaFAKEKEYFORTESTSONLY1234 here';

    expect(redactKeys(text)).toBe('bad key [redacted-key] and [redacted-key] here');
  });

  it('leaves normal text alone', () => {
    expect(redactKeys('quota exceeded')).toBe('quota exceeded');
  });
});

describe('parseJsonReply', () => {
  it('parses plain JSON and fenced JSON', () => {
    expect(parseJsonReply('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonReply('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it.each(['', '   ', 'not json', '[1,2]', '"text"', '{"a":'])('rejects %j', (reply) => {
    expect(() => parseJsonReply(reply)).toThrow(AgentJsonError);
  });
});
