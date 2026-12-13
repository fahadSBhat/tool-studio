import { EXAMPLE_SPECS } from '@studio/daedalus';
import { describe, expect, it } from 'vitest';
import { CODE_BUILD_SYSTEM, codeBuildUser, intakeSystem, planSystem } from '../agent.prompts';
import { decideIntake } from '../agent.rules';
import type { Base } from '../agent.schemas';
import { intakeSchema } from '../agent.schemas';
import { COLOUR_QUESTION_TEXT, colourOptions, pickedColours } from '../agent.styles';

const specBase: Base = { tier: 'SPEC', spec: EXAMPLE_SPECS[0]!.spec };

const decide = (fit: string, base: Base | null, scope = 'small') =>
  decideIntake({
    intake: intakeSchema.parse({
      understood: 'a calculator in gold and green',
      fit,
      scope,
      questions: [],
    }),
    prompt: 'an EMI calculator with golden and green',
    answers: [],
    base,
    codeEnabled: true,
    style: null,
  });

describe('the chosen colours', () => {
  const ask = (answer: string) => [{ question: COLOUR_QUESTION_TEXT, answer }];

  it('reach the builder as the palette, with what primary and secondary mean', () => {
    const text = codeBuildUser('a timer', ask(colourOptions()[0]!), null, null);

    expect(text).toContain('Colours chosen by the person: Gold and green — gold primary');
    expect(text).toMatch(/the primary colour is the main accent/);
    expect(text).toMatch(/the secondary colour supports it/);
    expect(text).toContain('data-palette="PRIMARY SECONDARY"');
  });

  it('tell the builder to recolour the page through data-palette, never with colour classes', () => {
    expect(CODE_BUILD_SYSTEM).toContain('data-palette="PRIMARY SECONDARY"');
    expect(CODE_BUILD_SYSTEM).toMatch(/re-themes the whole page and every UI kit component/);
    expect(CODE_BUILD_SYSTEM).toMatch(/page background is a tint of the primary colour/);
    expect(CODE_BUILD_SYSTEM).toMatch(/no palette classes like bg-amber-500/);
    expect(CODE_BUILD_SYSTEM).toMatch(/outermost element is `min-h-dvh bg-background/);
    for (const name of ['amber', 'emerald', 'neutral']) expect(CODE_BUILD_SYSTEM).toContain(name);
  });

  it('can be typed by the person', () => {
    const text = codeBuildUser('a timer', ask('primary navy, secondary orange'), null, null);

    expect(text).toContain('primary navy, secondary orange');
  });

  it.each(["App colours — keep the app's own theme", 'You choose', '', '  '])(
    'are not forced when the answer is "%s"',
    (answer) => {
      expect(pickedColours(ask(answer))).toBeNull();
      expect(codeBuildUser('a timer', ask(answer), null, null)).not.toContain(
        'Colours chosen by the person',
      );
    },
  );

  it('are found in a question the planner model wrote about colours, not only ours', () => {
    expect(pickedColours([{ question: 'What color palette do you want?', answer: 'Teal' }])).toBe(
      'Teal',
    );
    expect(pickedColours([{ question: 'Which colours do you prefer?', answer: 'Teal' }])).toBe(
      'Teal',
    );
  });

  it('are not mistaken for the style answer', () => {
    expect(
      pickedColours([{ question: 'Which style should it have?', answer: 'Modern — x' }]),
    ).toBeNull();
  });

  it('apply to a change too, when the person picks new colours in that request', () => {
    const base: Base = {
      tier: 'CODE',
      source: 'export default function App() { return null; }',
      manifest: { title: 'T', tagline: 'T', category: 'other', tags: [], storage: null },
    };

    expect(codeBuildUser('change the colours', ask('Blue and orange'), null, base)).toContain(
      'Colours chosen by the person: Blue and orange',
    );
  });
});

describe('asking for colours or a theme', () => {
  it('tells the planner a form tool cannot take colours, so a colour request is a code tool', () => {
    const text = intakeSystem(true);

    expect(text).toMatch(/ONE fixed look and cannot take colours/);
    expect(text).toMatch(/golden and green/);
    expect(text).toMatch(/choose "code" even if it is only a calculator/);
  });

  it('when code tools are off, says the colours are out of scope instead of promising them', () => {
    const text = intakeSystem(false);

    expect(text).toMatch(/cannot be applied to this kind of tool/);
    expect(text).not.toMatch(/choose "code" even if/);
  });

  it('makes a form tool plan list the colours as not done', () => {
    expect(planSystem('SPEC')).toMatch(/do not promise them: list that in "outOfScope"/);
    expect(planSystem('CODE')).not.toMatch(/do not promise them/);
  });

  it('treats moving a form tool to code as a new build, so the style question and a full rebuild apply', () => {
    const moved = decide('code', specBase, 'small');

    expect(moved.tier).toBe('CODE');
    expect(moved.outcome).toMatchObject({
      status: 'questions',
      questions: [{ id: 'colours' }, { id: 'style' }],
    });
  });

  it('does not ask for a style again when a code tool only gets a colour tweak', () => {
    const base: Base = {
      tier: 'CODE',
      source: 'export default function App() { return null; }',
      manifest: { title: 'T', tagline: 'T', category: 'other', tags: [], storage: null },
    };

    expect(decide('code', base, 'small').outcome).toBeNull();
  });
});
