import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { http } from '@/services/http';

import { STYLE_NAMES, STYLE_STORAGE_KEY } from '../studio.constants';
import { compareRefine, compareTool, createTool, planTool, refineTool } from '../studio.services';
import { readStoredStyle, styleFromAnswers, writeStoredStyle } from '../studio.utility';

vi.mock('@/services/http', () => ({ http: { post: vi.fn(() => Promise.resolve({})) } }));

const sent = () => vi.mocked(http.post).mock.calls.at(-1)?.[0].data as Record<string, unknown>;

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(http.post).mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe('the style names', () => {
  it('are the five the API accepts, in the order the planner offers them', () => {
    expect([...STYLE_NAMES]).toEqual(['Modern', 'Minimal', 'Creative', 'Professional', 'Friendly']);
  });
});

describe('styleFromAnswers', () => {
  const asked = 'Which style should it have?';

  it('finds the style from the option the user picked', () => {
    expect(
      styleFromAnswers([{ question: asked, answer: 'Creative — bold and playful, big type' }]),
    ).toBe('Creative');
  });

  it('does not care about the case of what was typed', () => {
    expect(styleFromAnswers([{ question: asked, answer: 'minimal' }])).toBe('Minimal');
  });

  it('ignores answers to other questions, even if they start with a style name', () => {
    expect(
      styleFromAnswers([{ question: 'Which currency?', answer: 'Modern euros please' }]),
    ).toBeNull();
  });

  it('is null when the style question was answered with something that is not a style', () => {
    expect(styleFromAnswers([{ question: asked, answer: 'You choose' }])).toBeNull();
    expect(styleFromAnswers([])).toBeNull();
  });

  it('takes the style from the right answer when several were given', () => {
    expect(
      styleFromAnswers([
        { question: 'Who is it for?', answer: 'Me' },
        { question: asked, answer: 'Friendly — soft and rounded' },
      ]),
    ).toBe('Friendly');
  });
});

describe('the remembered style in this browser', () => {
  it('is saved and read back', () => {
    writeStoredStyle('Professional');

    expect(readStoredStyle()).toBe('Professional');
    expect(window.localStorage.getItem(STYLE_STORAGE_KEY)).toBe('Professional');
  });

  it('is forgotten when set back to null', () => {
    writeStoredStyle('Modern');

    writeStoredStyle(null);

    expect(readStoredStyle()).toBeNull();
    expect(window.localStorage.getItem(STYLE_STORAGE_KEY)).toBeNull();
  });

  it('ignores a saved value that is not a style anymore', () => {
    window.localStorage.setItem(STYLE_STORAGE_KEY, 'Neon');

    expect(readStoredStyle()).toBeNull();
  });

  it('never throws when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(readStoredStyle()).toBeNull();
    expect(() => writeStoredStyle('Modern')).not.toThrow();
  });
});

describe('requests carry the remembered style', () => {
  const plan = undefined;

  it('sends it with the plan, build, refine and both comparison requests', async () => {
    await planTool('a timer', [], null, 'adk', 'Minimal');
    expect(sent()).toMatchObject({ style: 'Minimal', engine: 'adk' });
    await createTool('a timer', [], plan, 'CODE', 'adk', 'Minimal');
    expect(sent()).toMatchObject({ style: 'Minimal' });
    await refineTool('t1', 'bigger', [], plan, 'CODE', 'adk', 'Minimal');
    expect(sent()).toMatchObject({ style: 'Minimal' });
    await compareTool('a timer', [], plan, 'CODE', 'Minimal');
    expect(sent()).toMatchObject({ style: 'Minimal' });
    await compareRefine('t1', 'bigger', [], plan, 'CODE', 'Minimal');
    expect(sent()).toMatchObject({ style: 'Minimal' });
  });

  it('sends no style at all when none is set, so the planner can still ask', async () => {
    await planTool('a timer', [], null, 'langgraph', null);
    expect(sent()).not.toHaveProperty('style');
    await createTool('a timer', [], plan, 'CODE', 'langgraph', null);
    expect(sent()).not.toHaveProperty('style');
    await compareTool('a timer', [], plan, 'CODE', null);
    expect(sent()).not.toHaveProperty('style');
  });
});
