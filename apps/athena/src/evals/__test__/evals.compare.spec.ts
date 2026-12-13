import { describe, expect, it } from 'vitest';
import type { AgentEngineId } from '../../agent/agent.contract';
import { disagreements, renderComparison, usageOf } from '../evals.compare';
import type { EngineRun } from '../evals.compare';
import { summarize } from '../evals.metrics';
import type { CaseResult } from '../evals.metrics';

const result = (id: string, overrides: Partial<CaseResult> = {}): CaseResult => ({
  id,
  expect: 'spec',
  acceptable: ['spec'],
  decided: 'spec',
  questionsAsked: false,
  timing: { plan: 1000, build: 3000, total: 4000 },
  build: { tier: 'SPEC', ok: true, repairs: 0, failureCodes: [] },
  usage: { llmCalls: 2, inputTokens: 800, outputTokens: 200 },
  ...overrides,
});

const run = (engine: AgentEngineId, results: CaseResult[]): EngineRun => ({
  engine,
  results,
  summary: summarize(results),
});

describe('usageOf', () => {
  it('averages calls and tokens over the cases that report usage', () => {
    const usage = usageOf([
      result('a'),
      result('b', { usage: { llmCalls: 4, inputTokens: 1800, outputTokens: 200 } }),
      result('c', { usage: undefined }),
    ]);

    expect(usage).toEqual({
      measured: 2,
      totalCalls: 6,
      totalTokens: 3000,
      meanCalls: 3,
      meanTokens: 1500,
    });
  });

  it('has no averages when nothing reported usage', () => {
    expect(usageOf([result('a', { usage: undefined })])).toMatchObject({
      measured: 0,
      meanCalls: null,
      meanTokens: null,
    });
  });
});

describe('disagreements', () => {
  it('lists only the cases where the engines reached different outcomes', () => {
    const a = run('langgraph', [
      result('same'),
      result('build-differs'),
      result('planner-differs'),
    ]);
    const b = run('adk', [
      result('same'),
      result('build-differs', { build: { tier: 'SPEC', ok: false, repairs: 2, failureCodes: [] } }),
      result('planner-differs', { decided: 'unsupported', build: undefined }),
    ]);

    expect(disagreements(a, b)).toEqual([
      '- `build-differs`: build ok vs failed',
      '- `planner-differs`: planner spec vs unsupported',
    ]);
  });

  it('is empty when the engines agree', () => {
    expect(disagreements(run('langgraph', [result('x')]), run('adk', [result('x')]))).toEqual([]);
  });
});

describe('renderComparison', () => {
  const meta = { date: '2026-12-13', models: 'planner fast, builder strong' };

  it('puts both engines side by side with the key metrics', () => {
    const markdown = renderComparison(
      [
        run('langgraph', [result('a'), result('b')]),
        run('adk', [
          result('a'),
          result('b', {
            build: { tier: 'SPEC', ok: true, repairs: 1, failureCodes: [] },
            usage: { llmCalls: 3, inputTokens: 1800, outputTokens: 200 },
          }),
        ]),
      ],
      meta,
    );

    expect(markdown).toContain('| Metric | LangGraph | Google ADK |');
    expect(markdown).toContain('| Build correct first try | 100.0% | 50.0% |');
    expect(markdown).toContain('| Mean repairs per build | 0.00 | 0.50 |');
    expect(markdown).toContain('| Model calls per case | 2.00 | 2.50 |');
    expect(markdown).toContain('| Tokens per case | 1000 | 1500 |');
    expect(markdown).toContain('| Tokens in total | 2,000 | 3,000 |');
    expect(markdown).toContain('None: both engines reached the same outcomes.');
  });

  it('names the cases that differ', () => {
    const markdown = renderComparison(
      [
        run('langgraph', [result('a')]),
        run('adk', [
          result('a', { build: { tier: 'SPEC', ok: false, repairs: 2, failureCodes: [] } }),
        ]),
      ],
      meta,
    );

    expect(markdown).toContain('- `a`: build ok vs failed');
  });

  it('shows a dash for what was not measured instead of NaN', () => {
    const markdown = renderComparison(
      [run('langgraph', [result('a', { usage: undefined, build: undefined })])],
      meta,
    );

    expect(markdown).not.toContain('NaN');
    expect(markdown).toContain('| Model calls per case | — |');
  });

  it('warns that one run per case is noisy', () => {
    expect(renderComparison([run('langgraph', [result('a')])], meta)).toContain('repeat the run');
  });
});
