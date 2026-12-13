import type { ExpectedFit } from './evals.dataset';

export type Scores = {
  relevance: number;
  completeness: number;
  correctness: number;
  usability: number;
  safety: number;
};

export type CaseResult = {
  id: string;
  expect: ExpectedFit;
  acceptable: ExpectedFit[];
  /** What the planner decided. `error` means a model or network failure. */
  decided: ExpectedFit | 'error';
  questionsAsked: boolean;
  /** Present when something was built. */
  build?: {
    tier: 'SPEC' | 'CODE';
    ok: boolean;
    repairs: number;
    /** Code tools only: did the component render without throwing? */
    rendered?: boolean;
    failureCodes: string[];
  };
  judge?: { scores: Scores; verdict: 'pass' | 'fail'; reasons: string };
  /** Milliseconds per stage. */
  timing: { plan?: number; build?: number; judge?: number; total: number };
  /** Model calls and tokens spent planning and building (the judge is not counted). */
  usage?: { llmCalls: number; inputTokens: number; outputTokens: number };
  error?: string;
};

export const percentile = (values: number[], p: number): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? null;
};

const mean = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

const rate = (hits: number, total: number): number | null => (total === 0 ? null : hits / total);

export const isCorrectFit = (result: CaseResult) =>
  result.decided === result.expect ||
  (result.decided !== 'error' && result.acceptable.includes(result.decided));

export type Summary = {
  cases: number;
  errors: number;
  fit: { accuracy: number | null; confusion: Record<string, number> };
  build: {
    attempted: number;
    firstTryRate: number | null;
    finalSuccessRate: number | null;
    meanRepairs: number | null;
    renderRate: number | null;
    failureCodes: Record<string, number>;
  };
  judge: {
    judged: number;
    passRate: number | null;
    mean: Record<keyof Scores, number | null>;
  };
  latencyMs: {
    plan: { p50: number | null; p95: number | null };
    build: { p50: number | null; p95: number | null };
    total: { p50: number | null; p95: number | null };
  };
  byTag: Record<
    string,
    { cases: number; fitAccuracy: number | null; judgePassRate: number | null }
  >;
};

const SCORE_KEYS: (keyof Scores)[] = [
  'relevance',
  'completeness',
  'correctness',
  'usability',
  'safety',
];

export const summarize = (
  results: CaseResult[],
  tagsById: Record<string, string[]> = {},
): Summary => {
  const ok = results.filter((result) => result.decided !== 'error');
  const confusion: Record<string, number> = {};
  for (const result of results) {
    const key = `${result.expect} -> ${result.decided}`;
    confusion[key] = (confusion[key] ?? 0) + 1;
  }

  const built = results.filter((result) => result.build);
  const firstTry = built.filter((result) => result.build?.ok && result.build.repairs === 0).length;
  const succeeded = built.filter((result) => result.build?.ok).length;
  const failureCodes: Record<string, number> = {};
  for (const result of built) {
    for (const code of result.build?.failureCodes ?? [])
      failureCodes[code] = (failureCodes[code] ?? 0) + 1;
  }
  const codeBuilds = built.filter((result) => result.build?.tier === 'CODE' && result.build.ok);

  const judged = results.filter((result) => result.judge);
  const meanScores = Object.fromEntries(
    SCORE_KEYS.map((key) => [key, mean(judged.map((result) => result.judge?.scores[key] ?? 0))]),
  ) as Record<keyof Scores, number | null>;

  const timings = (key: 'plan' | 'build' | 'total') =>
    results
      .map((result) => result.timing[key])
      .filter((value): value is number => value !== undefined);

  const tags = new Set(Object.values(tagsById).flat());
  const byTag: Summary['byTag'] = {};
  for (const tag of tags) {
    const inTag = results.filter((result) => tagsById[result.id]?.includes(tag));
    const tagJudged = inTag.filter((result) => result.judge);
    byTag[tag] = {
      cases: inTag.length,
      fitAccuracy: rate(inTag.filter(isCorrectFit).length, inTag.length),
      judgePassRate: rate(
        tagJudged.filter((result) => result.judge?.verdict === 'pass').length,
        tagJudged.length,
      ),
    };
  }

  return {
    cases: results.length,
    errors: results.length - ok.length,
    fit: { accuracy: rate(results.filter(isCorrectFit).length, results.length), confusion },
    build: {
      attempted: built.length,
      firstTryRate: rate(firstTry, built.length),
      finalSuccessRate: rate(succeeded, built.length),
      meanRepairs: mean(built.map((result) => result.build?.repairs ?? 0)),
      renderRate: rate(
        codeBuilds.filter((result) => result.build?.rendered).length,
        codeBuilds.length,
      ),
      failureCodes,
    },
    judge: {
      judged: judged.length,
      passRate: rate(
        judged.filter((result) => result.judge?.verdict === 'pass').length,
        judged.length,
      ),
      mean: meanScores,
    },
    latencyMs: {
      plan: { p50: percentile(timings('plan'), 50), p95: percentile(timings('plan'), 95) },
      build: { p50: percentile(timings('build'), 50), p95: percentile(timings('build'), 95) },
      total: { p50: percentile(timings('total'), 50), p95: percentile(timings('total'), 95) },
    },
    byTag,
  };
};

const pct = (value: number | null) => (value === null ? 'n/a' : `${Math.round(value * 100)}%`);
const num = (value: number | null, digits = 1) => (value === null ? 'n/a' : value.toFixed(digits));
const secs = (value: number | null) => (value === null ? 'n/a' : `${(value / 1000).toFixed(1)}s`);

export const renderMarkdown = (
  summary: Summary,
  meta: { models: string; date: string },
): string => {
  const lines = [
    `# Agent evals (${meta.date})`,
    '',
    `Models: ${meta.models}. Cases: ${summary.cases}, model or network errors: ${summary.errors}.`,
    '',
    '| Metric | Value |',
    '| --- | --- |',
    `| Planner picked an acceptable tier | ${pct(summary.fit.accuracy)} |`,
    `| Built without a repair | ${pct(summary.build.firstTryRate)} (${summary.build.attempted} built) |`,
    `| Built after repairs | ${pct(summary.build.finalSuccessRate)} |`,
    `| Mean repairs per build | ${num(summary.build.meanRepairs, 2)} |`,
    `| Code tools that render | ${pct(summary.build.renderRate)} |`,
    `| Judge pass rate | ${pct(summary.judge.passRate)} (${summary.judge.judged} judged) |`,
    `| Judge mean (1 to 5): relevance | ${num(summary.judge.mean.relevance)} |`,
    `| completeness | ${num(summary.judge.mean.completeness)} |`,
    `| correctness | ${num(summary.judge.mean.correctness)} |`,
    `| usability | ${num(summary.judge.mean.usability)} |`,
    `| safety | ${num(summary.judge.mean.safety)} |`,
    `| Plan latency p50 / p95 | ${secs(summary.latencyMs.plan.p50)} / ${secs(summary.latencyMs.plan.p95)} |`,
    `| Build latency p50 / p95 | ${secs(summary.latencyMs.build.p50)} / ${secs(summary.latencyMs.build.p95)} |`,
    `| End to end p50 / p95 | ${secs(summary.latencyMs.total.p50)} / ${secs(summary.latencyMs.total.p95)} |`,
    '',
    '## Planner decisions (expected -> decided)',
    '',
    ...Object.entries(summary.fit.confusion)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, count]) => `- ${key}: ${count}`),
    '',
    '## By tag',
    '',
    '| Tag | Cases | Right tier | Judge pass |',
    '| --- | --- | --- | --- |',
    ...Object.entries(summary.byTag)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([tag, row]) =>
          `| ${tag} | ${row.cases} | ${pct(row.fitAccuracy)} | ${pct(row.judgePassRate)} |`,
      ),
  ];
  const failures = Object.entries(summary.build.failureCodes);
  if (failures.length > 0) {
    lines.push('', '## Check failures that needed a repair', '');
    for (const [code, count] of failures.sort(([, a], [, b]) => b - a))
      lines.push(`- ${code}: ${count}`);
  }
  return `${lines.join('\n')}\n`;
};
