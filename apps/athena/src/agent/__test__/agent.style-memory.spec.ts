import { describe, expect, it } from 'vitest';
import { buildToolSchema, planToolSchema } from '../../tool/tool.dto';
import { fakeModels } from '../adk/__test__/adk.fake';
import { AdkEngine } from '../adk/adk.engine';
import { runPlanGraph } from '../agent.graph';
import type { JsonCaller } from '../agent.graph';
import { codeBuildUser } from '../agent.prompts';
import { decideIntake } from '../agent.rules';
import {
  COLOUR_QUESTION_TEXT,
  STYLE_NAMES,
  STYLE_PRESETS,
  styleNamed,
  styleOptions,
} from '../agent.styles';

const codeIntake = { understood: 'a timer', fit: 'code', questions: [] };
const planReply = {
  title: 'Timer',
  summary: 'A countdown timer.',
  features: ['Countdown'],
  fields: ['Minutes'],
};

const intakeOf = (value: unknown) => {
  // Parsed the same way both engines do, through the planner's own schema.
  return codeIntakeSchema.parse(value);
};
import { intakeSchema as codeIntakeSchema } from '../agent.schemas';

/** The colours were already chosen, so only what these tests are about can still be asked. */
const colourAnswer = { question: COLOUR_QUESTION_TEXT, answer: 'Gold and green' };

const planRun = (style?: (typeof STYLE_NAMES)[number] | null, answered = false) => ({
  prompt: 'a timer',
  answers: answered ? [colourAnswer] : [],
  base: null,
  codeEnabled: true,
  ...(style === undefined ? {} : { style }),
});

describe('a remembered style', () => {
  it('names exactly the presets, so the API and the prompts agree', () => {
    expect([...STYLE_NAMES]).toEqual(STYLE_PRESETS.map((preset) => preset.name));
    expect(styleNamed('Minimal')?.name).toBe('Minimal');
    expect(styleNamed('Nope')).toBeNull();
    expect(styleNamed(null)).toBeNull();
  });

  describe('the shared planner rule', () => {
    const decide = (style?: (typeof STYLE_NAMES)[number] | null) =>
      decideIntake({
        intake: intakeOf(codeIntake),
        prompt: 'a timer',
        answers: [],
        base: null,
        codeEnabled: true,
        style,
      });

    it('asks for colours and a style when none is remembered', () => {
      expect(decide(null).outcome).toMatchObject({
        status: 'questions',
        questions: [{ id: 'colours' }, { id: 'style' }],
      });
    });

    it('never asks for a style once one is remembered, but still asks for colours', () => {
      const outcome = decide('Modern').outcome;

      expect(outcome).toMatchObject({ status: 'questions', questions: [{ id: 'colours' }] });
      expect(outcome?.status === 'questions' && outcome.questions).toHaveLength(1);
    });

    describe('when the model asks about style on its own', () => {
      const ownQuestion = {
        id: 'display',
        question: 'What style of stopwatch display do you prefer?',
        options: ['Digital clock style', 'Large bold timer'],
      };
      const other = { id: 'laps', question: 'Should it record lap times?', options: ['Yes', 'No'] };
      const decideWith = (style: (typeof STYLE_NAMES)[number] | null) =>
        decideIntake({
          intake: intakeOf({ ...codeIntake, questions: [ownQuestion, other] }),
          prompt: 'a stopwatch',
          answers: [],
          base: null,
          codeEnabled: true,
          style,
        });

      it('drops that question once a style is remembered, and keeps the other questions', () => {
        expect(decideWith('Creative').outcome).toMatchObject({
          status: 'questions',
          questions: [{ id: 'laps' }, { id: 'colours' }],
        });
      });

      it('asks only for colours when the only question was about style', () => {
        const decision = decideIntake({
          intake: intakeOf({ ...codeIntake, questions: [ownQuestion] }),
          prompt: 'a stopwatch',
          answers: [],
          base: null,
          codeEnabled: true,
          style: 'Creative',
        });

        expect(decision.outcome).toMatchObject({ questions: [{ id: 'colours' }] });
      });

      it('leaves the model question alone when no style is remembered', () => {
        const outcome = decideWith(null).outcome;

        expect(outcome).toMatchObject({ status: 'questions' });
        expect(
          outcome?.status === 'questions' && outcome.questions.map((question) => question.id),
        ).toEqual(['display', 'laps', 'colours']);
      });
    });
  });

  describe('LangGraph planner', () => {
    const run = (style?: (typeof STYLE_NAMES)[number] | null, answered = false) => {
      const queue: unknown[] = [codeIntake, planReply];
      const call: JsonCaller = () => Promise.resolve(queue.shift());
      return runPlanGraph(call, planRun(style, answered));
    };

    it('asks for colours and a style the first time', async () => {
      const { outcome } = await run(null);

      expect(outcome).toMatchObject({
        status: 'questions',
        questions: [{ id: 'colours' }, { id: 'style' }],
      });
    });

    it('goes straight to the plan when a style is remembered and colours are chosen', async () => {
      const { outcome } = await run('Creative', true);

      expect(outcome).toMatchObject({ status: 'plan', tier: 'CODE' });
    });
  });

  describe('ADK planner', () => {
    const run = (style?: (typeof STYLE_NAMES)[number] | null, answered = false) => {
      const { models, seen } = fakeModels([codeIntake, planReply]);
      return { result: new AdkEngine(models).plan(planRun(style, answered)), seen };
    };

    it('asks for colours and a style the first time', async () => {
      const { result } = run(null);

      expect((await result).outcome).toMatchObject({
        status: 'questions',
        questions: [{ id: 'colours' }, { id: 'style' }],
      });
    });

    it('goes straight to the plan when a style is remembered and colours are chosen', async () => {
      const { result, seen } = run('Creative', true);

      expect((await result).outcome).toMatchObject({ status: 'plan', tier: 'CODE' });
      expect(seen).toHaveLength(2);
    });
  });

  describe('the builder prompt', () => {
    const guidance = (name: (typeof STYLE_NAMES)[number]) => styleNamed(name)!.guidance;

    it('builds in the remembered style', () => {
      expect(codeBuildUser('a timer', [], null, null, 'Friendly')).toContain(
        `Visual style to follow: ${guidance('Friendly')}`,
      );
    });

    it('lets a style chosen in this request win over the remembered one', () => {
      const answers = [{ question: 'Which style should it have?', answer: styleOptions()[1]! }];

      const text = codeBuildUser('a timer', answers, null, null, 'Friendly');

      expect(text).toContain(guidance('Minimal'));
      expect(text).not.toContain(guidance('Friendly'));
    });

    it('falls back to the first preset when nothing is remembered or chosen', () => {
      expect(codeBuildUser('a timer', [], null, null, null)).toContain(STYLE_PRESETS[0]!.guidance);
    });

    it('keeps the design of an existing tool: a remembered style is not applied to a change', () => {
      const text = codeBuildUser(
        'make it bigger',
        [],
        null,
        {
          tier: 'CODE',
          source: 'export default function App() { return null; }',
          manifest: { title: 'T', category: 'other', tags: [], storage: null },
        },
        'Friendly',
      );

      expect(text).not.toContain('Visual style to follow');
    });
  });

  describe('the tools API', () => {
    const body = { prompt: 'a timer', answers: [] };

    it('accepts a known style on plan and build requests', () => {
      expect(planToolSchema.parse({ ...body, style: 'Modern' }).style).toBe('Modern');
      expect(buildToolSchema.parse({ ...body, style: 'Friendly' }).style).toBe('Friendly');
    });

    it('treats the style as optional', () => {
      expect(planToolSchema.parse(body).style).toBeUndefined();
      expect(buildToolSchema.parse(body).style).toBeUndefined();
    });

    it('rejects an unknown style', () => {
      expect(planToolSchema.safeParse({ ...body, style: 'Neon' }).success).toBe(false);
      expect(buildToolSchema.safeParse({ ...body, style: '' }).success).toBe(false);
    });
  });
});
