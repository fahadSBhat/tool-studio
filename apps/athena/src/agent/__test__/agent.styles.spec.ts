import { describe, expect, it } from 'vitest';
import { CODE_BUILD_SYSTEM, DESIGN_RULES, codeBuildUser } from '../agent.prompts';
import { STYLE_PRESETS, pickedStyle, styleOptions } from '../agent.styles';

describe('style presets', () => {
  it('offers named styles with a short description each', () => {
    expect(STYLE_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const option of styleOptions()) expect(option).toMatch(/^\w+ \u2014 .{10,}$/);
    for (const option of styleOptions()) expect(option.length).toBeLessThanOrEqual(120);
  });

  it('finds the preset behind an answer, however it is capitalised', () => {
    const [creative] = styleOptions().filter((option) => option.startsWith('Creative'));
    expect(pickedStyle([{ question: 'Which style?', answer: creative! }])?.name).toBe('Creative');
    expect(pickedStyle([{ question: 'q', answer: 'minimal please' }])?.name).toBe('Minimal');
    expect(pickedStyle([{ question: 'q', answer: 'Your choice' }])).toBeNull();
  });

  it('tells the builder which style to follow, defaulting to the first', () => {
    const chosen = codeBuildUser(
      'a page',
      [{ question: 'Which style?', answer: 'Creative � x' }],
      null,
      null,
    );
    const fallback = codeBuildUser('a page', [], null, null);

    expect(chosen).toContain('Visual style to follow:');
    expect(chosen).toContain(STYLE_PRESETS.find((p) => p.name === 'Creative')!.guidance);
    expect(fallback).toContain(STYLE_PRESETS[0]!.guidance);
  });

  it('does not restyle an existing tool that is only being changed', () => {
    const text = codeBuildUser('make the button bigger', [], null, {
      title: 'T',
      summary: 's',
      tier: 'CODE',
      source: 'x',
      manifest: {},
    } as never);
    expect(text).not.toContain('Visual style to follow:');
  });
});

describe('design rules from UI Skills', () => {
  it('are part of every code build prompt', () => {
    expect(CODE_BUILD_SYSTEM).toContain(DESIGN_RULES);
  });

  it('cover accessibility, motion and layout, in Tailwind terms, and avoid libraries the sandbox lacks', () => {
    expect(DESIGN_RULES).toMatch(/aria-label/);
    expect(DESIGN_RULES).toMatch(/prefers-reduced-motion/);
    expect(DESIGN_RULES).toMatch(/min-h-dvh/);
    expect(DESIGN_RULES).not.toMatch(/motion\/react|framer/i);
  });

  it('tell the builder about the UI kit and to write class names in full', () => {
    expect(CODE_BUILD_SYSTEM).toContain("from '@/components/ui/button'");
    expect(CODE_BUILD_SYSTEM).toContain("import { cn } from '@/lib/utils'");
    expect(CODE_BUILD_SYSTEM).toMatch(/Write every class name out in full/);
    expect(CODE_BUILD_SYSTEM).not.toContain('${uiKitGuide()}');
  });

  describe('composition with the UI kit', () => {
    it('forbid restyling the kit parts, which is what made generated tools look off', () => {
      expect(DESIGN_RULES).toMatch(/do NOT restyle them/);
      expect(DESIGN_RULES).toMatch(
        /Never put background, border, radius, shadow or padding classes on Card/,
      );
      expect(DESIGN_RULES).toMatch(/Do not colour a CardHeader as a band/);
    });

    it('give one layout recipe: centred container, cards with header and content, labelled fields', () => {
      expect(DESIGN_RULES).toMatch(/mx-auto w-full max-w-md/);
      expect(DESIGN_RULES).toMatch(/CardHeader \(CardTitle and optionally CardDescription\)/);
      expect(DESIGN_RULES).toMatch(/Label above its Input/);
      expect(DESIGN_RULES).toMatch(/grid gap-6 md:grid-cols-2/);
    });

    it('make the main result large and alone, with one primary action', () => {
      expect(DESIGN_RULES).toMatch(/text-4xl font-semibold tabular-nums/);
      expect(DESIGN_RULES).toMatch(/One primary Button per view/);
    });

    it('keep decoration and type restrained whatever the style', () => {
      expect(DESIGN_RULES).toMatch(
        /`rounded-xl` at most, `border` \(never border-2\), `shadow-sm` at most/,
      );
      expect(DESIGN_RULES).toMatch(/never larger than `text-3xl`/);
      expect(DESIGN_RULES).toMatch(/not from oversized type or extra effects/);
    });

    it('fix the spacing scale so gaps are the same everywhere', () => {
      expect(DESIGN_RULES).toMatch(
        /`gap-6` between cards, `gap-4` inside a card, `gap-2` between a label/,
      );
    });
  });
});
