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

  it('cover accessibility, motion and layout, and avoid libraries the sandbox lacks', () => {
    expect(DESIGN_RULES).toMatch(/aria-label/);
    expect(DESIGN_RULES).toMatch(/prefers-reduced-motion/);
    expect(DESIGN_RULES).toMatch(/100dvh/);
    expect(DESIGN_RULES).not.toMatch(/tailwind|motion\/react|framer/i);
  });
});
