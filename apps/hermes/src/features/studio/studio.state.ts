import type { Comparison, Engine, StudioAction, StudioState } from '@/types/studio';

import { ENGINE_LABELS } from './studio.utility';

/** "Google ADK could not build it: <why>", one line per engine that failed. */
const failureText = (failed: Partial<Record<Engine, string>>) =>
  (Object.keys(failed) as Engine[])
    .map((engine) => `${ENGINE_LABELS[engine]} could not build it: ${failed[engine]}`)
    .join(' ');

export const initialStudioState: StudioState = {
  toolId: null,
  error: null,
  reply: null,
  versions: [],
  current: null,
  flow: null,
  device: 'desktop',
  view: 'chat',
  reviewPlan: true,
  engine: 'langgraph',
  style: null,
  compare: null,
};

export const studioReducer = (state: StudioState, action: StudioAction): StudioState => {
  switch (action.type) {
    case 'submit':
      return {
        ...state,
        flow: {
          prompt: action.prompt,
          stage: 'planning',
          answers: [],
          questions: [],
          seconds: 0,
          ...(action.compare ? { compare: true } : {}),
        },
        error: null,
        reply: null,
        view: 'chat',
      };
    case 'replied':
      return { ...state, flow: null, reply: action.message, view: 'chat' };
    case 'tick':
      return state.flow
        ? { ...state, flow: { ...state.flow, seconds: state.flow.seconds + 1 } }
        : state;
    case 'asked':
      return state.flow
        ? {
            ...state,
            flow: { ...state.flow, stage: 'asking', questions: action.questions, seconds: 0 },
          }
        : state;
    case 'answered':
      return state.flow
        ? {
            ...state,
            flow: {
              ...state.flow,
              stage: 'planning',
              answers: [...state.flow.answers, ...action.answers],
              questions: [],
              seconds: 0,
            },
          }
        : state;
    case 'planned':
      return state.flow
        ? {
            ...state,
            flow: {
              ...state.flow,
              stage: 'review',
              plan: action.plan,
              tier: action.tier,
              planMetrics: action.metrics,
              seconds: 0,
            },
          }
        : state;
    case 'approved':
      return state.flow
        ? { ...state, flow: { ...state.flow, stage: 'building', seconds: 0 } }
        : state;
    case 'built':
      return {
        ...state,
        toolId: action.toolId,
        error: null,
        versions: [...state.versions, action.version],
        current: action.version.number,
        compare: null,
        flow: null,
        view: 'preview',
      };
    case 'compared': {
      const last = action.versions.at(-1);
      if (!last) {
        // Nothing was built: show why, and stay where we were.
        return { ...state, flow: null, error: failureText(action.failed), view: 'chat' };
      }
      const byEngine: Comparison['versions'] = {};
      for (const version of action.versions) {
        if (version.metrics) byEngine[version.metrics.engine] = version.number;
      }
      const engines = Object.keys(byEngine) as Engine[];
      return {
        ...state,
        toolId: action.toolId,
        // One engine failing is not the end: keep the other's result and say what happened.
        error: Object.keys(action.failed).length > 0 ? failureText(action.failed) : null,
        versions: [...state.versions, ...action.versions],
        current: last.number,
        // With only one result there is nothing to put side by side.
        compare:
          engines.length > 1 ? { versions: byEngine, failed: action.failed, view: 'both' } : null,
        flow: null,
        view: 'preview',
      };
    }
    case 'compareView':
      return state.compare ? { ...state, compare: { ...state.compare, view: action.view } } : state;
    case 'closeCompare':
      return { ...state, compare: null };
    case 'failed':
      return { ...state, flow: null, error: action.message, view: 'chat' };
    case 'dismissError':
      return { ...state, error: null };
    case 'cancel':
      return { ...state, flow: null };
    case 'preview':
      // Looking at one particular version leaves the side-by-side view.
      return { ...state, current: action.number, compare: null, view: 'preview' };
    case 'reset':
      return {
        ...initialStudioState,
        device: state.device,
        reviewPlan: state.reviewPlan,
        engine: state.engine,
        style: state.style,
      };
    case 'device':
      return { ...state, device: action.device };
    case 'view':
      return { ...state, view: action.view };
    case 'reviewPlan':
      return { ...state, reviewPlan: action.value };
    case 'style':
      // Allowed at any time, even mid-flow: picking a style when asked is how it gets remembered.
      return { ...state, style: action.style };
    case 'engine':
      // One flow uses one engine from plan to build, so the choice is locked while a flow runs.
      return state.flow ? state : { ...state, engine: action.engine };
    default:
      return state;
  }
};
