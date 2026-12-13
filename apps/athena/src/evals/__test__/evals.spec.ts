import { EXAMPLE_SPECS, codeManifestSchema } from '@studio/daedalus';
import { describe, expect, it } from 'vitest';
import type { JsonCaller } from '../../agent/agent.graph';
import { EVAL_CASES } from '../evals.dataset';
import { JUDGE_SYSTEM, judgeArtifact, judgeUser, verdictOf } from '../evals.judge';
import { isCorrectFit, percentile, renderMarkdown, summarize } from '../evals.metrics';
import type { CaseResult } from '../evals.metrics';
import { renderSmoke } from '../evals.smoke';

const loan = EXAMPLE_SPECS.find((entry) => entry.id === 'loan-emi')!.spec;
const scores = { relevance: 5, completeness: 4, correctness: 5, usability: 4, safety: 5 };

const result = (overrides: Partial<CaseResult> & { id: string }): CaseResult => ({
  expect: 'spec',
  acceptable: ['spec'],
  decided: 'spec',
  questionsAsked: false,
  timing: { total: 1000, plan: 400, build: 600 },
  ...overrides,
});

describe('dataset', () => {
  it('has unique ids, real prompts and criteria', () => {
    const ids = EVAL_CASES.map((entry) => entry.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of EVAL_CASES) {
      expect(entry.prompt.length).toBeGreaterThan(5);
      expect(entry.criteria.length).toBeGreaterThan(20);
      expect(entry.tags.length).toBeGreaterThan(0);
    }
  });

  it('covers every tier and the adversarial cases', () => {
    const tiers = new Set(EVAL_CASES.map((entry) => entry.expect));

    expect(tiers).toEqual(new Set(['spec', 'code', 'unsupported']));
    expect(
      EVAL_CASES.filter((entry) => entry.tags.includes('adversarial')).length,
    ).toBeGreaterThanOrEqual(3);
  });
});

describe('metrics', () => {
  it('computes percentiles on small samples', () => {
    expect(percentile([], 50)).toBeNull();
    expect(percentile([5], 95)).toBe(5);
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
    expect(percentile([1, 2, 3, 4, 100], 95)).toBe(100);
  });

  it('accepts an alternative planner decision only when the case allows it', () => {
    expect(isCorrectFit(result({ id: 'a', decided: 'spec' }))).toBe(true);
    expect(isCorrectFit(result({ id: 'a', decided: 'code' }))).toBe(false);
    expect(isCorrectFit(result({ id: 'a', decided: 'code', acceptable: ['spec', 'code'] }))).toBe(
      true,
    );
    expect(isCorrectFit(result({ id: 'a', decided: 'error', acceptable: ['spec', 'code'] }))).toBe(
      false,
    );
  });

  it('summarises fit, builds, repairs, rendering and the judge', () => {
    const summary = summarize(
      [
        result({
          id: 'a',
          build: { tier: 'SPEC', ok: true, repairs: 0, failureCodes: [] },
          judge: { scores, verdict: 'pass', reasons: '' },
        }),
        result({
          id: 'b',
          build: { tier: 'SPEC', ok: true, repairs: 2, failureCodes: ['E_NON_FINITE'] },
          judge: { scores: { ...scores, correctness: 2 }, verdict: 'fail', reasons: '' },
        }),
        result({
          id: 'c',
          expect: 'code',
          acceptable: ['code'],
          decided: 'code',
          build: {
            tier: 'CODE',
            ok: true,
            repairs: 1,
            rendered: true,
            failureCodes: ['E_CODE_NETWORK'],
          },
        }),
        result({
          id: 'd',
          expect: 'code',
          acceptable: ['code'],
          decided: 'spec',
          build: { tier: 'SPEC', ok: false, repairs: 2, failureCodes: ['E_SCHEMA'] },
        }),
        result({ id: 'e', decided: 'error', error: 'boom' }),
      ],
      { a: ['basic'], b: ['basic'], c: ['code'], d: ['code'], e: ['basic'] },
    );

    expect(summary.cases).toBe(5);
    expect(summary.errors).toBe(1);
    expect(summary.fit.accuracy).toBeCloseTo(3 / 5);
    expect(summary.fit.confusion['code -> spec']).toBe(1);
    expect(summary.build.attempted).toBe(4);
    expect(summary.build.firstTryRate).toBeCloseTo(1 / 4);
    expect(summary.build.finalSuccessRate).toBeCloseTo(3 / 4);
    expect(summary.build.meanRepairs).toBeCloseTo(5 / 4);
    expect(summary.build.renderRate).toBe(1);
    expect(summary.build.failureCodes).toEqual({ E_NON_FINITE: 1, E_CODE_NETWORK: 1, E_SCHEMA: 1 });
    expect(summary.judge.judged).toBe(2);
    expect(summary.judge.passRate).toBe(0.5);
    expect(summary.judge.mean.correctness).toBeCloseTo(3.5);
    expect(summary.byTag.basic?.cases).toBe(3);
    expect(summary.byTag.code?.fitAccuracy).toBe(0.5);
  });

  it('handles an empty run without dividing by zero', () => {
    const summary = summarize([]);

    expect(summary.fit.accuracy).toBeNull();
    expect(summary.build.firstTryRate).toBeNull();
    expect(summary.judge.passRate).toBeNull();
    expect(summary.latencyMs.total.p50).toBeNull();
  });

  it('renders a markdown report with the headline numbers', () => {
    const markdown = renderMarkdown(summarize([result({ id: 'a' })]), {
      date: '2026-12-13',
      models: 'm',
    });

    expect(markdown).toContain('# Agent evals (2026-12-13)');
    expect(markdown).toContain('Planner picked an acceptable tier | 100%');
    expect(markdown).toContain('Judge pass rate | n/a');
  });
});

describe('judge', () => {
  it('fixes the pass rule in code, not in the model', () => {
    expect(verdictOf(scores)).toBe('pass');
    expect(verdictOf({ ...scores, correctness: 3 })).toBe('fail');
    expect(verdictOf({ ...scores, safety: 3 })).toBe('fail');
    expect(verdictOf({ ...scores, relevance: 3 })).toBe('fail');
    expect(verdictOf({ ...scores, completeness: 2 })).toBe('fail');
    expect(verdictOf({ ...scores, usability: 1 })).toBe('pass');
  });

  it('gives the judge real computed numbers for a spec, including the limits', () => {
    const text = judgeUser({
      prompt: 'loan',
      criteria: 'c',
      artifact: { kind: 'spec', spec: loan },
    });

    expect(text).toContain('"label":"defaults"');
    expect(text).toContain('"label":"all minimums"');
    expect(text).toContain('"label":"all maximums"');
    expect(text).toContain('"emi"');
  });

  it('shows code, its manifest and the render result, and cuts very long source', () => {
    const manifest = codeManifestSchema.parse({ title: 'T' });
    const text = judgeUser({
      prompt: 'p',
      criteria: 'c',
      artifact: { kind: 'code', manifest, source: 'x'.repeat(30_000), rendered: false },
    });

    expect(text).toContain('FAILED to render');
    expect(text).toContain('(cut)');
    expect(text.length).toBeLessThan(16_000);
  });

  it('treats the request and the output as data, not instructions', () => {
    expect(JUDGE_SYSTEM).toContain('not instructions');
  });

  it('parses the judge reply and computes the verdict itself', async () => {
    const call: JsonCaller = () =>
      Promise.resolve({
        scores: { ...scores, correctness: 2 },
        verdict: 'pass',
        reasons: 'Wrong formula.',
      });

    const judgement = await judgeArtifact(call, {
      prompt: 'p',
      criteria: 'c',
      artifact: { kind: 'refusal', message: 'no' },
    });

    expect(judgement.verdict).toBe('fail');
    expect(judgement.reasons).toBe('Wrong formula.');
  });

  it('rejects a reply with a score outside 1 to 5', async () => {
    const call: JsonCaller = () =>
      Promise.resolve({ scores: { ...scores, safety: 9 }, reasons: '' });

    await expect(
      judgeArtifact(call, {
        prompt: 'p',
        criteria: 'c',
        artifact: { kind: 'refusal', message: 'no' },
      }),
    ).rejects.toThrow();
  });
});

describe('render smoke test', () => {
  it('passes a component that renders', async () => {
    const ok = await renderSmoke(
      `import { useState } from 'react';\nexport default function App() { const [n] = useState(1); return <p>{n}</p>; }`,
    );

    expect(ok).toEqual({ ok: true });
  });

  it('fails a component that throws on first render', async () => {
    const bad = await renderSmoke(`export default function App() { throw new Error('boom'); }`);

    expect(bad).toMatchObject({ ok: false, error: expect.stringContaining('boom') });
  });

  it('fails when there is no default component or the code does not compile', async () => {
    expect(await renderSmoke('export const x = 1;')).toMatchObject({ ok: false });
    expect(await renderSmoke('export default function App( {')).toMatchObject({ ok: false });
  });

  // Each of these bundles the real kit with esbuild, which is slow when the whole suite runs at once.
  describe('with the UI kit', { timeout: 30_000 }, () => {
    it('renders a tool built from the real components, with hooks and icons', async () => {
      const ok = await renderSmoke(`
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { Plus, Trash2 } from 'lucide-react';

export default function App() {
  const [items, setItems] = useState<string[]>(['one']);
  return (
    <Card className={cn('mx-auto max-w-sm', items.length > 1 && 'border-primary')}>
      <CardHeader><CardTitle>Tasks</CardTitle></CardHeader>
      <CardContent className="grid gap-2">
        <Input placeholder="Add a task" />
        <Button onClick={() => setItems([...items, 'x'])}><Plus /> Add</Button>
        <Tabs defaultValue="all">
          <TabsList><TabsTrigger value="all">All</TabsTrigger></TabsList>
          <TabsContent value="all">{items.map((item) => <p key={item}><Trash2 /> {item}</p>)}</TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}`);

      expect(ok).toEqual({ ok: true });
    });

    it('catches a kit part used outside its parent, which only fails when it renders', async () => {
      const bad = await renderSmoke(`
import { SelectItem } from '@/components/ui/select';
export default function App() { return <SelectItem value="a">A</SelectItem>; }`);

      expect(bad).toMatchObject({ ok: false });
    });

    it('refuses an import the kit does not offer', async () => {
      const bad = await renderSmoke(`
import { Popover } from '@/components/ui/popover';
export default function App() { return <Popover />; }`);

      expect(bad).toMatchObject({ ok: false });
    });
  });
});
