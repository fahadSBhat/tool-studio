import { EXAMPLE_SPECS } from '@studio/daedalus';
import {
  BadGatewayException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { planToolSchema, buildToolSchema } from '../../tool/tool.dto';
import { fakeModels } from '../adk/__test__/adk.fake';
import { DEFAULT_ENGINE, GENERATOR_BY_ENGINE, MODEL_GENERATORS } from '../agent.contract';
import type { JsonCaller } from '../agent.graph';
import { AgentService } from '../agent.service';

const loan = EXAMPLE_SPECS.find((entry) => entry.id === 'loan-emi')!.spec;
const buildInput = { prompt: 'loan calculator', answers: [], plan: null, base: null };
const planInput = { prompt: 'loan calculator', answers: [], base: null };
const clearIntake = { understood: 'A loan calculator', fit: 'spec', questions: [] };
const planReply = {
  title: 'Loan EMI calculator',
  summary: 'Monthly payment for a loan.',
  features: ['Monthly payment'],
  fields: ['Amount'],
};

const makeService = (options: {
  langgraph?: JsonCaller;
  adkReplies?: unknown[];
  settings?: Record<string, unknown>;
}) => {
  const config = { get: vi.fn(() => undefined) };
  const settings = {
    findValuesByKeys: vi.fn((keys: string[]) =>
      Promise.resolve(
        Object.fromEntries(
          keys
            .filter((key) => key in (options.settings ?? {}))
            .map((key) => [key, options.settings?.[key]]),
        ),
      ),
    ),
  };
  const adk = fakeModels(options.adkReplies ?? []);
  const service = new AgentService(
    config as never,
    settings as never,
    options.langgraph,
    adk.models,
  );
  return { service, adk };
};

describe('engine selection', () => {
  it('uses LangGraph unless told otherwise', async () => {
    const caller = vi.fn<JsonCaller>(() => Promise.resolve(loan));
    const { service, adk } = makeService({ langgraph: caller, adkReplies: [loan] });

    const built = await service.build(buildInput);

    expect(DEFAULT_ENGINE).toBe('langgraph');
    expect(built.metrics).toMatchObject({ engine: 'langgraph', repairs: 0, llmCalls: 1 });
    expect(caller).toHaveBeenCalledTimes(1);
    expect(adk.seen).toHaveLength(0);
  });

  it('runs the same request on ADK when asked, without touching the LangGraph model', async () => {
    const caller = vi.fn<JsonCaller>(() => Promise.resolve(loan));
    const { service, adk } = makeService({ langgraph: caller, adkReplies: [loan] });

    const built = await service.build(buildInput, 'adk');

    expect(built.metrics).toMatchObject({ engine: 'adk', repairs: 0, llmCalls: 1 });
    expect(adk.seen).toHaveLength(1);
    expect(caller).not.toHaveBeenCalled();
  });

  it('gives both engines the same answer for the same model reply', async () => {
    const { service } = makeService({
      langgraph: () => Promise.resolve(loan),
      adkReplies: [loan],
    });

    const viaLangGraph = await service.build(buildInput, 'langgraph');
    const viaAdk = await service.build(buildInput, 'adk');

    expect(viaAdk.spec).toEqual(viaLangGraph.spec);
    expect(viaAdk.repairs).toBe(viaLangGraph.repairs);
  });

  it('plans on either engine and reports the same outcome', async () => {
    const replies = [clearIntake, planReply];
    const queue = [...replies];
    const { service } = makeService({
      langgraph: () => Promise.resolve(queue.shift()),
      adkReplies: replies,
      // With code tools off a form tool is not asked for colours, so the outcome is a plain plan.
      settings: { 'tools.codeTierEnabled': false },
    });

    const viaLangGraph = await service.plan(planInput, 'langgraph');
    const viaAdk = await service.plan(planInput, 'adk');

    expect(viaAdk.outcome).toEqual(viaLangGraph.outcome);
    expect(viaAdk.metrics).toMatchObject({ engine: 'adk', llmCalls: 2 });
    expect(viaLangGraph.metrics).toMatchObject({ engine: 'langgraph', llmCalls: 2 });
  });

  it('keeps the old result shape: repairs and trace beside the metrics', async () => {
    const { service } = makeService({ adkReplies: [{ v: 1, title: 'Broken' }, loan] });

    const built = await service.build(buildInput, 'adk');

    expect(built.repairs).toBe(1);
    expect(built.trace).toEqual(built.metrics.trace);
    expect(built.trace).toContain('verify: ok');
  });

  it('can switch ADK off without affecting LangGraph', async () => {
    const { service, adk } = makeService({
      langgraph: () => Promise.resolve(loan),
      adkReplies: [loan],
      settings: { 'ai.adkEnabled': false },
    });

    await expect(service.build(buildInput, 'adk')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(service.build(buildInput, 'langgraph')).resolves.toMatchObject({ repairs: 0 });
    expect(adk.seen).toHaveLength(0);
  });

  it('answers 422 with the issues and the run metrics when ADK cannot build a valid spec', async () => {
    const bad = { v: 1, title: 'Broken' };
    const { service } = makeService({ adkReplies: [bad, bad, bad] });

    const error = await service.build(buildInput, 'adk').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
      issues: expect.any(Array),
      metrics: { engine: 'adk', repairs: 2, llmCalls: 3 },
    });
  });

  it('hides ADK provider errors behind a bad gateway, like LangGraph', async () => {
    const { service } = makeService({
      adkReplies: [new Error('quota exceeded for key AQ.secret1234567890')],
    });

    const error = await service.build(buildInput, 'adk').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BadGatewayException);
    expect((error as Error).message).not.toContain('AQ.secret');
  });

  it('maps an unusable ADK planner answer to a bad gateway', async () => {
    const { service } = makeService({ adkReplies: ['nope', 'still nope'] });

    const error = await service.plan(planInput, 'adk').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BadGatewayException);
    expect((error as Error).message).toContain('unusable answer');
  });
});

describe('engine in the tools API', () => {
  it('defaults to LangGraph and accepts only known engines', () => {
    expect(planToolSchema.parse({ prompt: 'a loan tool', answers: [] }).engine).toBe('langgraph');
    expect(buildToolSchema.parse({ prompt: 'a loan tool', answers: [] }).engine).toBe('langgraph');
    expect(
      buildToolSchema.parse({ prompt: 'a loan tool', answers: [], engine: 'adk' }).engine,
    ).toBe('adk');
    expect(
      buildToolSchema.safeParse({ prompt: 'a loan tool', answers: [], engine: 'crew' }).success,
    ).toBe(false);
  });

  it('records the engine on each version and counts both toward the daily build limit', () => {
    expect(GENERATOR_BY_ENGINE).toEqual({ langgraph: 'gemini', adk: 'gemini-adk' });
    // The `generator` column is varchar(20), and the limit query filters on this list.
    expect(MODEL_GENERATORS).toEqual(expect.arrayContaining(['gemini', 'gemini-adk']));
    expect(MODEL_GENERATORS.every((value) => value.length <= 20)).toBe(true);
  });
});
