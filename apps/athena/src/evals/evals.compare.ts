import type { AgentEngineId } from '../agent/agent.contract';
import type { CaseResult, Summary } from './evals.metrics';

export type EngineRun = { engine: AgentEngineId; results: CaseResult[]; summary: Summary };

const LABEL: Record<AgentEngineId, string> = { langgraph: 'LangGraph', adk: 'Google ADK' };

const NONE = '—';

const pct = (value: number | null) => (value === null ? NONE : `${(value * 100).toFixed(1)}%`);
const num = (value: number | null, digits = 2) => (value === null ? NONE : value.toFixed(digits));
const secs = (value: number | null) => (value === null ? NONE : `${(value / 1000).toFixed(1)}s`);
const count = (value: number) => value.toLocaleString('en-US');

/** What planning and building cost across the cases that report usage. */
export const usageOf = (results: CaseResult[]) => {
  const measured = results.filter((result) => result.usage);
  const sum = (pick: (usage: NonNullable<CaseResult['usage']>) => number) =>
    measured.reduce((total, result) => total + (result.usage ? pick(result.usage) : 0), 0);
  const calls = sum((usage) => usage.llmCalls);
  const tokens = sum((usage) => usage.inputTokens + usage.outputTokens);
  return {
    measured: measured.length,
    totalCalls: calls,
    totalTokens: tokens,
    meanCalls: measured.length === 0 ? null : calls / measured.length,
    meanTokens: measured.length === 0 ? null : tokens / measured.length,
  };
};

/** Cases where the engines did something different, which is where to look for framework effects. */
export const disagreements = (a: EngineRun, b: EngineRun): string[] => {
  const byId = new Map(b.results.map((result) => [result.id, result]));
  const lines: string[] = [];
  for (const left of a.results) {
    const right = byId.get(left.id);
    if (!right) continue;
    const parts: string[] = [];
    if (left.decided !== right.decided) {
      parts.push(`planner ${left.decided} vs ${right.decided}`);
    }
    if (left.build && right.build && left.build.ok !== right.build.ok) {
      parts.push(`build ${left.build.ok ? 'ok' : 'failed'} vs ${right.build.ok ? 'ok' : 'failed'}`);
    }
    if (left.judge && right.judge && left.judge.verdict !== right.judge.verdict) {
      parts.push(`judge ${left.judge.verdict} vs ${right.judge.verdict}`);
    }
    if (parts.length > 0) lines.push(`- \`${left.id}\`: ${parts.join('; ')}`);
  }
  return lines;
};

export const renderComparison = (
  runs: EngineRun[],
  meta: { date: string; models: string },
): string => {
  const rows: [string, (run: EngineRun) => string][] = [
    ['Cases', (run) => String(run.summary.cases)],
    ['Errors (model or network)', (run) => String(run.summary.errors)],
    ['Planner fit accuracy', (run) => pct(run.summary.fit.accuracy)],
    ['Builds attempted', (run) => String(run.summary.build.attempted)],
    ['Build correct first try', (run) => pct(run.summary.build.firstTryRate)],
    ['Build success after repairs', (run) => pct(run.summary.build.finalSuccessRate)],
    ['Mean repairs per build', (run) => num(run.summary.build.meanRepairs)],
    ['Code tools that render', (run) => pct(run.summary.build.renderRate)],
    ['Judge pass rate', (run) => pct(run.summary.judge.passRate)],
    ['Judge mean: correctness', (run) => num(run.summary.judge.mean.correctness)],
    ['Judge mean: completeness', (run) => num(run.summary.judge.mean.completeness)],
    ['Latency p50: plan', (run) => secs(run.summary.latencyMs.plan.p50)],
    ['Latency p50: build', (run) => secs(run.summary.latencyMs.build.p50)],
    ['Latency p50: total', (run) => secs(run.summary.latencyMs.total.p50)],
    ['Latency p95: total', (run) => secs(run.summary.latencyMs.total.p95)],
    ['Model calls per case', (run) => num(usageOf(run.results).meanCalls)],
    ['Tokens per case', (run) => num(usageOf(run.results).meanTokens, 0)],
    ['Tokens in total', (run) => count(usageOf(run.results).totalTokens)],
  ];

  const header = `| Metric | ${runs.map((run) => LABEL[run.engine]).join(' | ')} |`;
  const divider = `| --- | ${runs.map(() => '---').join(' | ')} |`;
  const body = rows.map(([name, value]) => `| ${name} | ${runs.map(value).join(' | ')} |`);

  const [first, second] = runs;
  const differing = first && second && runs.length === 2 ? disagreements(first, second) : [];

  return [
    `# Engine comparison, ${meta.date}`,
    '',
    `Same cases, same prompts, same models and the same judge. ${meta.models}`,
    '',
    header,
    divider,
    ...body,
    '',
    ...(runs.length === 2
      ? [
          '## Cases where the engines differ',
          '',
          ...(differing.length > 0 ? differing : ['None: both engines reached the same outcomes.']),
          '',
        ]
      : []),
    'Each case ran once per engine. Model output varies between runs, so differences of a few ' +
      'percentage points are noise: repeat the run before drawing conclusions.',
    '',
  ].join('\n');
};
