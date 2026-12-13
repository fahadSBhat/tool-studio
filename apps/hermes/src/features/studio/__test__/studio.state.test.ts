import { describe, expect, it } from 'vitest';

import { EXAMPLE_SPECS } from '@studio/daedalus';

import type { Plan, StudioState, Version } from '@/types/studio';

import { initialStudioState, studioReducer } from '../studio.state';

const plan: Plan = {
  title: 'A loan EMI calculator',
  summary: 'Monthly payment for a loan',
  features: [],
  fields: [],
  layout: 'Form with a result panel',
  assumptions: [],
  outOfScope: [],
};

const version = (number: number, prompt = 'prompt'): Version => ({
  kind: 'SPEC',
  number,
  prompt,
  plan,
  spec: EXAMPLE_SPECS[0]!.spec,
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

describe('remembered style', () => {
  it('starts with no style, so the planner asks the first time', () => {
    expect(initialStudioState.style).toBeNull();
  });

  it('sets the style, and clears it again to be asked once more', () => {
    const chosen = studioReducer(initialStudioState, { type: 'style', style: 'Creative' });

    expect(chosen.style).toBe('Creative');
    expect(studioReducer(chosen, { type: 'style', style: null }).style).toBeNull();
  });

  it('can be set while a request is running, which is how answering the planner remembers it', () => {
    const running = studioReducer(initialStudioState, { type: 'submit', prompt: 'a timer' });

    const state = studioReducer(running, { type: 'style', style: 'Minimal' });

    expect(state.style).toBe('Minimal');
    expect(state.flow).toEqual(running.flow);
  });

  it('keeps the style when starting a new app', () => {
    const state = studioReducer({ ...withVersions(2), style: 'Friendly' }, { type: 'reset' });

    expect(state.style).toBe('Friendly');
    expect(state.versions).toEqual([]);
  });
});

describe('comparing the two engines', () => {
  const built = (number: number, engine: 'langgraph' | 'adk'): Version => ({
    ...version(number, 'a loan calculator'),
    metrics: {
      engine,
      durationMs: 1000,
      llmCalls: 1,
      inputTokens: 10,
      outputTokens: 5,
      repairs: 0,
    },
  });

  it('marks the flow as a comparison when it starts from the compare button', () => {
    const state = studioReducer(initialStudioState, {
      type: 'submit',
      prompt: 'a tracker',
      compare: true,
    });

    expect(state.flow?.compare).toBe(true);
    expect(
      studioReducer(initialStudioState, { type: 'submit', prompt: 'x' }).flow?.compare,
    ).toBeUndefined();
  });

  it('shows both results side by side, remembers which version is which, and lands on the newest', () => {
    const state = studioReducer(
      studioReducer(initialStudioState, { type: 'submit', prompt: 'x', compare: true }),
      {
        type: 'compared',
        toolId: 't1',
        versions: [built(1, 'langgraph'), built(2, 'adk')],
        failed: {},
      },
    );

    expect(state.versions.map((entry) => entry.number)).toEqual([1, 2]);
    expect(state.current).toBe(2);
    expect(state.toolId).toBe('t1');
    expect(state.compare).toEqual({ versions: { langgraph: 1, adk: 2 }, failed: {}, view: 'both' });
    expect(state.flow).toBeNull();
    expect(state.view).toBe('preview');
    expect(state.error).toBeNull();
  });

  it('numbers the versions after the ones a tool already has', () => {
    const state = studioReducer(withVersions(2), {
      type: 'compared',
      toolId: 't1',
      versions: [built(3, 'langgraph'), built(4, 'adk')],
      failed: {},
    });

    expect(state.versions.map((entry) => entry.number)).toEqual([1, 2, 3, 4]);
    expect(state.compare?.versions).toEqual({ langgraph: 3, adk: 4 });
  });

  it('keeps the result that worked when one engine fails, and says what happened', () => {
    const state = studioReducer(initialStudioState, {
      type: 'compared',
      toolId: 't1',
      versions: [built(1, 'langgraph')],
      failed: { adk: 'The assistant is not available right now.' },
    });

    expect(state.versions).toHaveLength(1);
    expect(state.compare).toBeNull();
    expect(state.error).toBe(
      'Google ADK could not build it: The assistant is not available right now.',
    );
    expect(state.view).toBe('preview');
  });

  it('stays in the chat with the reasons when neither engine could build it', () => {
    const state = studioReducer(
      studioReducer(initialStudioState, { type: 'submit', prompt: 'x', compare: true }),
      { type: 'compared', toolId: 't1', versions: [], failed: { langgraph: 'no', adk: 'nope' } },
    );

    expect(state.versions).toEqual([]);
    expect(state.flow).toBeNull();
    expect(state.view).toBe('chat');
    expect(state.error).toBe(
      'LangGraph could not build it: no Google ADK could not build it: nope',
    );
  });

  it('switches between either engine and both', () => {
    const compared = studioReducer(initialStudioState, {
      type: 'compared',
      toolId: 't1',
      versions: [built(1, 'langgraph'), built(2, 'adk')],
      failed: {},
    });

    expect(studioReducer(compared, { type: 'compareView', view: 'adk' }).compare?.view).toBe('adk');
    expect(
      studioReducer(studioReducer(compared, { type: 'compareView', view: 'langgraph' }), {
        type: 'compareView',
        view: 'both',
      }).compare?.view,
    ).toBe('both');
  });

  it('ignores a view change when nothing is being compared', () => {
    expect(studioReducer(initialStudioState, { type: 'compareView', view: 'adk' })).toBe(
      initialStudioState,
    );
  });

  it('leaves the comparison when you close it, preview one version, or build normally', () => {
    const compared = studioReducer(initialStudioState, {
      type: 'compared',
      toolId: 't1',
      versions: [built(1, 'langgraph'), built(2, 'adk')],
      failed: {},
    });

    expect(studioReducer(compared, { type: 'closeCompare' }).compare).toBeNull();
    expect(studioReducer(compared, { type: 'preview', number: 1 }).compare).toBeNull();
    expect(
      studioReducer(compared, { type: 'built', version: built(3, 'adk'), toolId: 't1' }).compare,
    ).toBeNull();
    expect(studioReducer(compared, { type: 'reset' }).compare).toBeNull();
  });
});

describe('engine choice', () => {
  const metrics = {
    engine: 'adk' as const,
    durationMs: 2100,
    llmCalls: 2,
    inputTokens: 900,
    outputTokens: 300,
    repairs: 0,
  };

  it('defaults to LangGraph', () => {
    expect(initialStudioState.engine).toBe('langgraph');
  });

  it('switches engine when nothing is running', () => {
    const state = studioReducer(initialStudioState, { type: 'engine', engine: 'adk' });

    expect(state.engine).toBe('adk');
  });

  it('ignores a switch while a flow runs, so plan and build use one engine', () => {
    const running = studioReducer(initialStudioState, { type: 'submit', prompt: 'x' });

    const state = studioReducer(running, { type: 'engine', engine: 'adk' });

    expect(state.engine).toBe('langgraph');
  });

  it('keeps the engine when starting a new app', () => {
    const state = studioReducer({ ...withVersions(2), engine: 'adk' }, { type: 'reset' });

    expect(state.engine).toBe('adk');
  });

  it('keeps what the planning step cost for the plan card', () => {
    const planning = studioReducer(initialStudioState, { type: 'submit', prompt: 'x' });

    const state = studioReducer(planning, { type: 'planned', plan, tier: 'SPEC', metrics });

    expect(state.flow).toMatchObject({ stage: 'review', planMetrics: metrics });
  });
});
