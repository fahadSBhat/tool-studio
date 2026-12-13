import type { StudioAction, StudioState } from '@/types/studio';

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
};

export const studioReducer = (state: StudioState, action: StudioAction): StudioState => {
  switch (action.type) {
    case 'submit':
      return {
        ...state,
        flow: { prompt: action.prompt, stage: 'planning', answers: [], questions: [], seconds: 0 },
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
        flow: null,
        view: 'preview',
      };
    case 'failed':
      return { ...state, flow: null, error: action.message, view: 'chat' };
    case 'dismissError':
      return { ...state, error: null };
    case 'cancel':
      return { ...state, flow: null };
    case 'preview':
      return { ...state, current: action.number, view: 'preview' };
    case 'reset':
      return { ...initialStudioState, device: state.device, reviewPlan: state.reviewPlan };
    case 'device':
      return { ...state, device: action.device };
    case 'view':
      return { ...state, view: action.view };
    case 'reviewPlan':
      return { ...state, reviewPlan: action.value };
    default:
      return state;
  }
};
