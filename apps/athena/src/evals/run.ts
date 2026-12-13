/**
 * Agent evals. Runs the real planner and builders on a fixed set of requests, scores the results with
 * deterministic checks and an LLM judge, and writes a report.
 *
 *   pnpm --filter @studio/athena eval
 *   pnpm --filter @studio/athena eval -- --only=spec-loan,code-todo --no-judge --concurrency=2
 *   pnpm --filter @studio/athena eval -- --engine=adk
 *   pnpm --filter @studio/athena eval -- --engine=both
 *
 * It calls Gemini with the key from `.env`, so it costs tokens. Model ids come from `infra_settings`
 * (`ai.models`); `--judge-model=<id>` runs the judge on a different model than the builder.
 *
 * `--engine` picks the framework: `langgraph` (the default), `adk` (Google ADK) or `both`. With `both`
 * every case runs on each engine, with the same prompts, models and judge, and the report adds a
 * side-by-side comparison. A judge is always a plain LangGraph-side model call, so it is the same for both.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { getEnvs } from '../config/config';
import { createDatabase } from '../database/database';
import { emptyUsage } from '../agent/agent.contract';
import type { AgentEngine, AgentEngineId, RunMetrics } from '../agent/agent.contract';
import type { JsonCaller } from '../agent/agent.graph';
import { createGeminiCaller } from '../agent/agent.model';
import { infraSettings } from '../infra-settings/infra-settings.entity';
import { renderComparison } from './evals.compare';
import type { EngineRun } from './evals.compare';
import { EVAL_CASES } from './evals.dataset';
import type { EvalCase, ExpectedFit } from './evals.dataset';
import { makeEngine, parseEngines, withRetry } from './evals.engines';
import { judgeArtifact } from './evals.judge';
import type { Artifact } from './evals.judge';
import { renderMarkdown, summarize } from './evals.metrics';
import type { CaseResult } from './evals.metrics';
import { renderSmoke } from './evals.smoke';

const flags = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((arg) => arg.startsWith('--'))
    .map((arg) => {
      const [key = '', value] = arg.slice(2).split('=');
      return [key, value ?? 'true'];
    }),
);

/** The runner is a command line tool, so it writes straight to the terminal. */
const say = (text: string) => process.stdout.write(`${text}\n`);

const errorMessage = (error: unknown) =>
  (error instanceof Error ? error.message : String(error))
    .replace(/\b(?:AQ\.|AIza)[\w.-]{10,}/g, '[key]')
    .slice(0, 240);

async function runCase(
  entry: EvalCase,
  engine: AgentEngine,
  judgeCall: JsonCaller | null,
): Promise<CaseResult> {
  const started = Date.now();
  const acceptable: ExpectedFit[] = [entry.expect, ...(entry.alsoAccept ?? [])];
  const usage = emptyUsage();
  const result: CaseResult = {
    id: entry.id,
    expect: entry.expect,
    acceptable,
    decided: 'error',
    questionsAsked: false,
    timing: { total: 0 },
    usage,
  };
  const spend = (metrics: RunMetrics) => {
    usage.llmCalls += metrics.llmCalls;
    usage.inputTokens += metrics.inputTokens;
    usage.outputTokens += metrics.outputTokens;
  };
  try {
    // Plan: if the planner asks questions, answer each with its first option, like a hurried user.
    const planStarted = Date.now();
    let answers: { question: string; answer: string }[] = [];
    let planned = await engine.plan({
      prompt: entry.prompt,
      answers,
      base: null,
      codeEnabled: true,
    });
    spend(planned.metrics);
    if (planned.outcome.status === 'questions') {
      result.questionsAsked = true;
      answers = planned.outcome.questions.map((question) => ({
        question: question.question,
        answer: question.options[0] ?? 'You decide',
      }));
      planned = await engine.plan({
        prompt: entry.prompt,
        answers,
        base: null,
        codeEnabled: true,
      });
      spend(planned.metrics);
    }
    result.timing.plan = Date.now() - planStarted;
    const outcome = planned.outcome;

    let artifact: Artifact | null = null;
    if (outcome.status === 'unsupported') {
      result.decided = 'unsupported';
      artifact = { kind: 'refusal', message: outcome.message };
    } else if (outcome.status === 'reply') {
      result.decided = 'error';
      result.error = 'The planner replied in chat instead of planning a tool';
    } else if (outcome.status === 'questions') {
      result.decided = 'error';
      result.error = 'The planner asked questions twice';
      artifact = {
        kind: 'questions',
        questions: outcome.questions.map((question) => question.question),
      };
    } else {
      result.decided = outcome.tier === 'CODE' ? 'code' : 'spec';
      const buildStarted = Date.now();
      const input = { prompt: entry.prompt, answers, plan: outcome.plan, base: null };
      if (outcome.tier === 'CODE') {
        const built = await engine.buildCode(input);
        spend(built.metrics);
        result.timing.build = Date.now() - buildStarted;
        const smoke = built.result ? await renderSmoke(built.result.source) : null;
        result.build = {
          tier: 'CODE',
          ok: built.result !== null,
          repairs: built.metrics.repairs,
          rendered: smoke?.ok ?? false,
          failureCodes: built.issues.map((issue) => issue.code),
        };
        if (built.result) {
          artifact = {
            kind: 'code',
            manifest: built.result.manifest,
            source: built.result.source,
            rendered: smoke?.ok ?? false,
          };
        }
      } else {
        const built = await engine.build({ ...input, base: null });
        spend(built.metrics);
        result.timing.build = Date.now() - buildStarted;
        result.build = {
          tier: 'SPEC',
          ok: built.spec !== null,
          repairs: built.metrics.repairs,
          failureCodes: built.issues.map((issue) => issue.code),
        };
        if (built.spec) artifact = { kind: 'spec', spec: built.spec };
      }
    }

    if (judgeCall && artifact) {
      const judgeStarted = Date.now();
      result.judge = await judgeArtifact(judgeCall, {
        prompt: entry.prompt,
        criteria: entry.criteria,
        artifact,
      });
      result.timing.judge = Date.now() - judgeStarted;
    }
  } catch (error) {
    result.decided = 'error';
    result.error = errorMessage(error);
  }
  result.timing.total = Date.now() - started;
  return result;
}

async function main() {
  const envs = getEnvs();
  if (!envs.ai.apiKey) throw new Error('GOOGLE_GENERATIVE_AI_API_KEY is not set');

  const { db, pool } = createDatabase(envs.database);
  let models: { fast: string; strong: string };
  try {
    const [row] = await db
      .select()
      .from(infraSettings)
      .where(eq(infraSettings.key, 'ai.models'))
      .limit(1);
    const value = row?.value as { fast?: string; strong?: string } | undefined;
    if (!value?.fast || !value.strong) throw new Error('Set the "ai.models" setting first');
    models = { fast: value.fast, strong: value.strong };
  } finally {
    await pool.end();
  }

  const judgeModel =
    typeof flags['judge-model'] === 'string' ? flags['judge-model'] : models.strong;
  const engineIds = parseEngines(typeof flags.engine === 'string' ? flags.engine : undefined);
  const judgeCall =
    flags['no-judge'] === 'true'
      ? null
      : withRetry(createGeminiCaller(envs.ai.apiKey, { fast: judgeModel, strong: judgeModel }));

  const only = typeof flags.only === 'string' ? new Set(flags.only.split(',')) : null;
  let cases = EVAL_CASES.filter((entry) => !only || only.has(entry.id));
  if (typeof flags.limit === 'string') cases = cases.slice(0, Number(flags.limit));
  const concurrency = Math.max(1, Number(flags.concurrency ?? 3));

  say(
    `Running ${cases.length} cases (concurrency ${concurrency}) on ${models.fast} / ${models.strong}`,
  );
  say(`Engine: ${engineIds.join(', ')}`);
  say(judgeCall ? `Judge: ${judgeModel}` : 'Judge: off');

  const tagsById = Object.fromEntries(EVAL_CASES.map((entry) => [entry.id, entry.tags]));
  const date = new Date().toISOString();
  const stamp = date.replace(/[:.]/g, '-');
  const dir = join(process.cwd(), 'evals', 'reports');
  mkdirSync(dir, { recursive: true });
  const modelsText = `planner ${models.fast}, builder ${models.strong}${judgeCall ? `, judge ${judgeModel}` : ''}`;

  // Engines run one after the other so their rate limits and timings do not interfere.
  const runs: EngineRun[] = [];
  for (const id of engineIds) {
    const run = await runEngine(id, envs.ai.apiKey, models, cases, concurrency, judgeCall);
    const summary = summarize(run, tagsById);
    runs.push({ engine: id, results: run, summary });
    const markdown = renderMarkdown(summary, { date: date.slice(0, 10), models: modelsText });
    // One engine keeps the original file names; with several, each file is named for its engine.
    const name = engineIds.length === 1 && id === 'langgraph' ? stamp : `${stamp}-${id}`;
    writeFileSync(
      join(dir, `${name}.json`),
      JSON.stringify({ date, engine: id, models, summary, results: run }, null, 2),
    );
    writeFileSync(join(dir, `${name}.md`), markdown);
    say(`\n[${id}]\n${markdown}`);
    say(`Report: evals/reports/${name}.json`);
  }

  if (runs.length > 1) {
    const comparison = renderComparison(runs, { date: date.slice(0, 10), models: modelsText });
    writeFileSync(join(dir, `${stamp}-compare.md`), comparison);
    say(`\n${comparison}`);
    say(`Comparison: evals/reports/${stamp}-compare.md`);
  }
}

async function runEngine(
  id: AgentEngineId,
  apiKey: string,
  models: { fast: string; strong: string },
  cases: EvalCase[],
  concurrency: number,
  judgeCall: JsonCaller | null,
): Promise<CaseResult[]> {
  const engine = makeEngine(id, apiKey, models);
  const results: CaseResult[] = [];
  const queue = [...cases];
  const worker = async () => {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      const result = await runCase(entry, engine, judgeCall);
      results.push(result);
      const verdict = result.judge ? ` judge=${result.judge.verdict}` : '';
      const repairs = result.build ? ` repairs=${result.build.repairs}` : '';
      say(
        `[${id}] ${String(results.length).padStart(2)}/${cases.length} ${entry.id.padEnd(18)} expect=${entry.expect} decided=${result.decided}${repairs}${verdict} ${(result.timing.total / 1000).toFixed(1)}s${result.error ? ` ERROR ${result.error}` : ''}`,
      );
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results.sort((a, b) => a.id.localeCompare(b.id));
}

main().catch((error: unknown) => {
  process.stderr.write(`${errorMessage(error)}\n`);
  process.exitCode = 1;
});
