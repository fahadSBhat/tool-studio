'use client';

import { useEffect, useReducer } from 'react';

import type { Answer } from '@/types/studio';

import { STAGE_DELAY_MS } from './studio.constants';
import { buildDemoPlan, buildDemoQuestions } from './studio.demo';
import { createTool, refineTool, restoreVersion } from './studio.services';
import { initialStudioState, studioReducer } from './studio.state';
import { errorText, versionFromApi } from './studio.utility';

export const useStudioFlow = () => {
  const [state, dispatch] = useReducer(studioReducer, initialStudioState);
  const stage = state.flow?.stage;
  const prompt = state.flow?.prompt;
  const answers = state.flow?.answers;
  const asked = (answers?.length ?? 0) > 0;
  const { reviewPlan } = state;

  useEffect(() => {
    if (!stage) return;
    const interval = setInterval(() => dispatch({ type: 'tick' }), 1000);
    return () => clearInterval(interval);
  }, [stage]);

  useEffect(() => {
    if (stage !== 'planning' || !prompt) return;
    const delay = asked ? STAGE_DELAY_MS.replanning : STAGE_DELAY_MS.planning;
    const timeout = setTimeout(() => {
      if (asked) return dispatch({ type: 'planned', plan: buildDemoPlan(prompt, answers ?? []) });
      return dispatch({ type: 'asked', questions: buildDemoQuestions() });
    }, delay);
    return () => clearTimeout(timeout);
  }, [stage, prompt, asked, answers]);

  useEffect(() => {
    if (stage !== 'review' || reviewPlan) return;
    dispatch({ type: 'approved' });
  }, [stage, reviewPlan]);

  const { toolId } = state;
  useEffect(() => {
    if (stage !== 'building' || !prompt) return;
    let cancelled = false;
    const run = toolId ? refineTool(toolId, prompt) : createTool(prompt);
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
  }, [stage, prompt, toolId]);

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
