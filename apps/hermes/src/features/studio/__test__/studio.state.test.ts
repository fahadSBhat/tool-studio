import { describe, expect, it } from 'vitest';

import { TEMPLATES } from '@studio/daedalus';

import type { Plan, StudioState, Version } from '@/types/studio';

import { buildDemoPlan } from '../studio.demo';
import { initialStudioState, studioReducer } from '../studio.state';

const plan: Plan = buildDemoPlan('A loan EMI calculator with amount and rate', []);

const version = (number: number, prompt = 'prompt'): Version => ({
  number,
  prompt,
  plan,
  spec: TEMPLATES[0]!.spec,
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
    const built = studioReducer(building, { type: 'built', version: version(1), toolId: 'tool-1' });

    expect(built.flow).toBeNull();
    expect(built.toolId).toBe('tool-1');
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
  it('a failed build keeps the versions, drops the flow and shows the message', () => {
    const state = studioReducer(
      {
        ...withVersions(1),
        flow: { prompt: 'x', stage: 'building', answers: [], questions: [], seconds: 2 },
      },
      { type: 'failed', message: 'No template matches that request yet.' },
    );

    expect(state.flow).toBeNull();
    expect(state.error).toBe('No template matches that request yet.');
    expect(state.versions).toHaveLength(1);
    expect(studioReducer(state, { type: 'dismissError' }).error).toBeNull();
  });

  it('a new prompt clears the previous error', () => {
    const state = studioReducer(
      { ...initialStudioState, error: 'old' },
      { type: 'submit', prompt: 'y' },
    );

    expect(state.error).toBeNull();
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
