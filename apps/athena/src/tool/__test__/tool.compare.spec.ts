import { BadGatewayException, UnprocessableEntityException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AGENT_ENGINES } from '../../agent/agent.contract';
import type { AgentEngineId } from '../../agent/agent.contract';
import {
  failureMessage,
  failureMetrics,
  firstFailure,
  settleEngines,
  succeeded,
} from '../tool.compare';
import { buildToolSchema, compareToolSchema } from '../tool.dto';

const metrics = {
  engine: 'adk' as const,
  durationMs: 900,
  llmCalls: 3,
  inputTokens: 100,
  outputTokens: 50,
  repairs: 2,
  trace: [],
};

describe('settleEngines', () => {
  it('runs every engine from the same input and keeps each result', async () => {
    const seen: AgentEngineId[] = [];

    const outcomes = await settleEngines((engine) => {
      seen.push(engine);
      return Promise.resolve(`built by ${engine}`);
    });

    expect(seen).toEqual(['langgraph', 'adk']);
    expect(outcomes).toEqual([
      { engine: 'langgraph', ok: true, value: 'built by langgraph' },
      { engine: 'adk', ok: true, value: 'built by adk' },
    ]);
  });

  it('starts both engines before either finishes, so they really run at the same time', async () => {
    let running = 0;
    let peak = 0;

    await settleEngines(async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
    });

    expect(peak).toBe(AGENT_ENGINES.length);
  });

  it('does not let one failing engine hide the other engine result', async () => {
    const outcomes = await settleEngines((engine) =>
      engine === 'adk'
        ? Promise.reject(new BadGatewayException('The assistant is not available right now.'))
        : Promise.resolve('ok'),
    );

    expect(outcomes[0]).toEqual({ engine: 'langgraph', ok: true, value: 'ok' });
    expect(outcomes[1]).toMatchObject({
      engine: 'adk',
      ok: false,
      message: 'The assistant is not available right now.',
    });
    expect(succeeded(outcomes).map((outcome) => outcome.engine)).toEqual(['langgraph']);
  });

  it('keeps the same order whichever engine finishes first', async () => {
    const outcomes = await settleEngines(async (engine) => {
      await new Promise((resolve) => setTimeout(resolve, engine === 'langgraph' ? 20 : 1));
      return engine;
    });

    expect(outcomes.map((outcome) => outcome.engine)).toEqual(['langgraph', 'adk']);
  });
});

describe('failure messages', () => {
  it('uses the API message for errors the API raised', () => {
    expect(
      failureMessage(new BadGatewayException('The assistant is not available right now.')),
    ).toBe('The assistant is not available right now.');
  });

  it('never shows a raw provider error', () => {
    expect(failureMessage(new Error('quota exceeded for key AQ.secret1234567890'))).toBe(
      'The build failed. Try again.',
    );
    expect(failureMessage('boom')).toBe('The build failed. Try again.');
  });

  it('keeps what a failed build cost, so the comparison can still show it', () => {
    const error = new UnprocessableEntityException({ message: 'no valid tool', metrics });

    expect(failureMetrics(error)).toEqual(metrics);
    expect(failureMetrics(new BadGatewayException('x'))).toBeUndefined();
    expect(failureMetrics(new Error('x'))).toBeUndefined();
  });

  it('carries the cost of a failed attempt on the outcome', async () => {
    const outcomes = await settleEngines(() =>
      Promise.reject(new UnprocessableEntityException({ message: 'no valid tool', metrics })),
    );

    expect(outcomes[0]).toMatchObject({ ok: false, message: 'no valid tool', metrics });
  });
});

describe('when every engine fails', () => {
  it('rethrows the first failure so it answers like one failed build', async () => {
    const first = new UnprocessableEntityException('no valid tool');
    const outcomes = await settleEngines((engine) =>
      Promise.reject(engine === 'langgraph' ? first : new BadGatewayException('later')),
    );

    expect(succeeded(outcomes)).toEqual([]);
    expect(firstFailure(outcomes)).toBe(first);
  });
});

describe('the compare request', () => {
  const body = { prompt: 'a loan calculator', answers: [] };

  it('is a build request without an engine, because it uses every engine', () => {
    expect(compareToolSchema.parse(body)).toMatchObject({
      prompt: 'a loan calculator',
      tier: 'SPEC',
    });
    expect(compareToolSchema.safeParse({ ...body, engine: 'adk' }).success).toBe(false);
  });

  it('accepts the same fields a build does, including the plan, tier and style', () => {
    const parsed = compareToolSchema.parse({ ...body, tier: 'CODE', style: 'Modern' });

    expect(parsed).toMatchObject({ tier: 'CODE', style: 'Modern' });
    expect(buildToolSchema.parse({ ...body, tier: 'CODE', style: 'Modern' })).toMatchObject({
      tier: 'CODE',
      style: 'Modern',
    });
  });
});
