'use client';

import { useEffect, useReducer } from 'react';

import type { Answer } from '@/types/studio';

import { createTool, planTool, refineTool, restoreVersion } from './studio.services';
import { initialStudioState, studioReducer } from './studio.state';
import { errorText, versionFromApi } from './studio.utility';

export const useStudioFlow = () => {
  const [state, dispatch] = useReducer(studioReducer, initialStudioState);
  const stage = state.flow?.stage;
  const prompt = state.flow?.prompt;
  const answers = state.flow?.answers;
  const { reviewPlan, engine } = state;
  const flowTier = state.flow?.tier;

  useEffect(() => {
    if (!stage) return;
    const interval = setInterval(() => dispatch({ type: 'tick' }), 1000);
    return () => clearInterval(interval);
  }, [stage]);

  const { toolId } = state;
  useEffect(() => {
    if (stage !== 'planning' || !prompt) return;
    let cancelled = false;
    planTool(prompt, answers ?? [], toolId, engine)
      .then((outcome) => {
        if (cancelled) return;
        if (outcome.status === 'questions')
          return dispatch({ type: 'asked', questions: outcome.questions });
        if (outcome.status === 'plan')
          return dispatch({
            type: 'planned',
            plan: outcome.plan,
            tier: outcome.tier,
            metrics: outcome.metrics,
          });
        if (outcome.status === 'reply')
          return dispatch({ type: 'replied', message: outcome.message });
        return dispatch({ type: 'failed', message: outcome.message });
      })
      .catch((error: unknown) => {
        if (!cancelled) dispatch({ type: 'failed', message: errorText(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [stage, prompt, answers, toolId, engine]);
  useEffect(() => {
    // Custom code always needs an explicit yes, even when plan review is switched off.
    if (stage !== 'review' || reviewPlan || flowTier === 'CODE') return;
    dispatch({ type: 'approved' });
  }, [stage, reviewPlan, flowTier]);

  const plan = state.flow?.plan;
  const tier = state.flow?.tier ?? 'SPEC';
  useEffect(() => {
    if (stage !== 'building' || !prompt) return;
    let cancelled = false;
    const given = answers ?? [];
    const run = toolId
      ? refineTool(toolId, prompt, given, plan, tier, engine)
      : createTool(prompt, given, plan, tier, engine);
    run
      .then((result) => {
        if (cancelled) return;
        dispatch({ type: 'built', version: versionFromApi(result), toolId: result.tool.id });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        dispatch({ type: 'failed', message: errorText(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [stage, prompt, answers, plan, tier, toolId, engine]);

  const answer = (entries: Answer[]) => dispatch({ type: 'answered', answers: entries });

  const restore = (number: number) => {
    if (!toolId) return;
    restoreVersion(toolId, number)
      .then((result) =>
        dispatch({ type: 'built', version: versionFromApi(result), toolId: result.tool.id }),
      )
      .catch((error: unknown) => dispatch({ type: 'failed', message: errorText(error) }));
  };

  return { state, dispatch, answer, restore };
};
