import { describe, expect, it } from 'vitest';

import type { Plan, StudioState, Version } from '@/types/studio';

import { buildDemoPlan } from '../studio.demo';
import { initialStudioState, studioReducer } from '../studio.state';

const plan: Plan = buildDemoPlan('A loan EMI calculator with amount and rate', []);

const version = (number: number, prompt = 'prompt'): Version => ({
  number,
  prompt,
  plan,
  createdAt: '2026-12-13T10:00:00.000Z',
});

const withVersions = (count: number): StudioState => ({
  ...initialStudioState,
  versions: Array.from({ length: count }, (_, index) => version(index + 1)),
  current: count,
});

describe('studio flow', () => {
  it('starts planning on submit and returns to the chat view', () => {
    const state = studioReducer(
      { ...initialStudioState, view: 'preview' },
      { type: 'submit', prompt: 'a tracker' },
    );

    expect(state.flow).toMatchObject({ prompt: 'a tracker', stage: 'planning', seconds: 0 });
    expect(state.view).toBe('chat');
  });

  it('counts seconds only while a flow is running', () => {
    const idle = studioReducer(initialStudioState, { type: 'tick' });
    const running = studioReducer(
      studioReducer(initialStudioState, { type: 'submit', prompt: 'x' }),
      { type: 'tick' },
    );

    expect(idle.flow).toBeNull();
    expect(running.flow?.seconds).toBe(1);
  });

  it('keeps answers and goes back to planning after the questions', () => {
    const asking = studioReducer(
      studioReducer(initialStudioState, { type: 'submit', prompt: 'x' }),
      { type: 'asked', questions: [{ id: 'q', question: 'Who?', options: [] }] },
    );
    const answered = studioReducer(asking, {
      type: 'answered',
      answers: [{ question: 'Who?', answer: 'My team' }],
    });

    expect(asking.flow?.stage).toBe('asking');
    expect(answered.flow).toMatchObject({ stage: 'planning', questions: [] });
    expect(answered.flow?.answers).toEqual([{ question: 'Who?', answer: 'My team' }]);
  });

  it('adds a version and switches to the preview when a build finishes', () => {
    const building = studioReducer(
      studioReducer(initialStudioState, { type: 'submit', prompt: 'x' }),
      { type: 'approved' },
    );
    const built = studioReducer(building, { type: 'built', version: version(1) });

    expect(built.flow).toBeNull();
    expect(built.current).toBe(1);
    expect(built.view).toBe('preview');
    expect(built.versions).toHaveLength(1);
  });

  it('cancel drops the flow and keeps the versions', () => {
    const state = studioReducer(
      {
        ...withVersions(2),
        flow: { prompt: 'x', stage: 'asking', answers: [], questions: [], seconds: 4 },
      },
      { type: 'cancel' },
    );

    expect(state.flow).toBeNull();
    expect(state.versions).toHaveLength(2);
  });
});

describe('versions', () => {
  it('restore copies an old version forward and never rewrites history', () => {
    const state = studioReducer(withVersions(2), {
      type: 'restore',
      number: 1,
      at: '2026-12-13T11:00:00.000Z',
    });

    expect(state.versions).toHaveLength(3);
    expect(state.versions[0]?.number).toBe(1);
    expect(state.versions[2]).toMatchObject({ number: 3, prompt: 'Restored v1' });
    expect(state.current).toBe(3);
  });

  it('restore of a missing version changes nothing', () => {
    const before = withVersions(1);

    expect(studioReducer(before, { type: 'restore', number: 9, at: 'x' })).toBe(before);
  });

  it('preview switches the viewed version and the view', () => {
    const state = studioReducer(withVersions(3), { type: 'preview', number: 1 });

    expect(state.current).toBe(1);
    expect(state.view).toBe('preview');
  });

  it('new app clears the work but keeps the preferences', () => {
    const state = studioReducer(
      { ...withVersions(2), device: 'mobile', reviewPlan: false },
      { type: 'reset' },
    );

    expect(state.versions).toEqual([]);
    expect(state.current).toBeNull();
    expect(state.device).toBe('mobile');
    expect(state.reviewPlan).toBe(false);
  });
});

describe('demo plan', () => {
  it('titles the plan from the first clause of the prompt', () => {
    expect(buildDemoPlan('A loan EMI calculator with amount, rate and tenure', []).title).toBe(
      'A loan EMI calculator',
    );
  });

  it('turns answers into visible assumptions', () => {
    expect(
      buildDemoPlan('x', [{ question: 'Who will use this tool?', answer: 'My team' }]).assumptions,
    ).toEqual(['Who will use this tool? My team']);
  });
});
