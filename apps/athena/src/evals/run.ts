/**
 * Agent evals. Runs the real planner and builders on a fixed set of requests, scores the results with
 * deterministic checks and an LLM judge, and writes a report.
 *
 *   pnpm --filter @studio/athena eval
 *   pnpm --filter @studio/athena eval -- --only=spec-loan,code-todo --no-judge --concurrency=2
 *
 * It calls Gemini with the key from `.env`, so it costs tokens. Model ids come from `infra_settings`
 * (`ai.models`); `--judge-model=<id>` runs the judge on a different model than the builder.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { getEnvs } from '../config/config';
import { createDatabase } from '../database/database';
import { AGENT_CALLER_RETRY } from '../agent/agent.constants';
import { runBuildGraph, runCodeBuildGraph, runPlanGraph } from '../agent/agent.graph';
import type { JsonCaller } from '../agent/agent.graph';
import { createGeminiCaller } from '../agent/agent.model';
import { infraSettings } from '../infra-settings/infra-settings.entity';
import { EVAL_CASES } from './evals.dataset';
import type { EvalCase, ExpectedFit } from './evals.dataset';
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TRANSIENT =
  /\b(429|500|502|503|504)\b|overloaded|high demand|UNAVAILABLE|timed out|fetch failed/i;

/** Retries a model call a few times when Google answers with a rate limit or a busy error. */
const withRetry =
  (call: JsonCaller): JsonCaller =>
  async (input) => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await call(input);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const delay = AGENT_CALLER_RETRY.delaysMs[attempt];
        if (delay === undefined || !TRANSIENT.test(message)) throw error;
        await sleep(delay);
      }
    }
  };

const errorMessage = (error: unknown) =>
  (error instanceof Error ? error.message : String(error))
    .replace(/\b(?:AQ\.|AIza)[\w.-]{10,}/g, '[key]')
    .slice(0, 240);

async function runCase(
  entry: EvalCase,
  call: JsonCaller,
  judgeCall: JsonCaller | null,
): Promise<CaseResult> {
  const started = Date.now();
  const acceptable: ExpectedFit[] = [entry.expect, ...(entry.alsoAccept ?? [])];
  const result: CaseResult = {
    id: entry.id,
    expect: entry.expect,
    acceptable,
    decided: 'error',
    questionsAsked: false,
    timing: { total: 0 },
  };
  try {
    // Plan: if the planner asks questions, answer each with its first option, like a hurried user.
    const planStarted = Date.now();
    let answers: { question: string; answer: string }[] = [];
    let planned = await runPlanGraph(call, {
      prompt: entry.prompt,
      answers,
      base: null,
      codeEnabled: true,
    });
    if (planned.outcome.status === 'questions') {
      result.questionsAsked = true;
      answers = planned.outcome.questions.map((question) => ({
        question: question.question,
        answer: question.options[0] ?? 'You decide',
      }));
      planned = await runPlanGraph(call, {
        prompt: entry.prompt,
        answers,
        base: null,
        codeEnabled: true,
      });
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
        const built = await runCodeBuildGraph(call, input);
        result.timing.build = Date.now() - buildStarted;
        const smoke = built.result ? await renderSmoke(built.result.source) : null;
        result.build = {
          tier: 'CODE',
          ok: built.result !== null,
          repairs: built.repairs,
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
        const built = await runBuildGraph(call, { ...input, base: null });
        result.timing.build = Date.now() - buildStarted;
        result.build = {
          tier: 'SPEC',
          ok: built.spec !== null,
          repairs: built.repairs,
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
  const call = withRetry(createGeminiCaller(envs.ai.apiKey, models));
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
  say(judgeCall ? `Judge: ${judgeModel}` : 'Judge: off');

  const results: CaseResult[] = [];
  const queue = [...cases];
  const worker = async () => {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      const result = await runCase(entry, call, judgeCall);
      results.push(result);
      const verdict = result.judge ? ` judge=${result.judge.verdict}` : '';
      const repairs = result.build ? ` repairs=${result.build.repairs}` : '';
      say(
        `${String(results.length).padStart(2)}/${cases.length} ${entry.id.padEnd(18)} expect=${entry.expect} decided=${result.decided}${repairs}${verdict} ${(result.timing.total / 1000).toFixed(1)}s${result.error ? ` ERROR ${result.error}` : ''}`,
      );
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  results.sort((a, b) => a.id.localeCompare(b.id));

  const tagsById = Object.fromEntries(EVAL_CASES.map((entry) => [entry.id, entry.tags]));
  const summary = summarize(results, tagsById);
  const date = new Date().toISOString();
  const markdown = renderMarkdown(summary, {
    date: date.slice(0, 10),
    models: `planner ${models.fast}, builder ${models.strong}${judgeCall ? `, judge ${judgeModel}` : ''}`,
  });

  const dir = join(process.cwd(), 'evals', 'reports');
  mkdirSync(dir, { recursive: true });
  const stamp = date.replace(/[:.]/g, '-');
  writeFileSync(
    join(dir, `${stamp}.json`),
    JSON.stringify({ date, models, summary, results }, null, 2),
  );
  writeFileSync(join(dir, `${stamp}.md`), markdown);
  say(`\n${markdown}`);
  say(`Report: evals/reports/${stamp}.json`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${errorMessage(error)}\n`);
  process.exitCode = 1;
});
