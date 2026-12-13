'use client';

import { useEffect, useReducer } from 'react';

import type { Answer } from '@/types/studio';

import { STAGE_DELAY_MS } from './studio.constants';
import { buildDemoPlan, buildDemoQuestions } from './studio.demo';
import { initialStudioState, studioReducer } from './studio.state';

export const useStudioFlow = () => {
  const [state, dispatch] = useReducer(studioReducer, initialStudioState);
  const stage = state.flow?.stage;
  const prompt = state.flow?.prompt;
  const answers = state.flow?.answers;
  const plan = state.flow?.plan;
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

  useEffect(() => {
    if (stage !== 'building' || !prompt || !plan) return;
    const timeout = setTimeout(
      () =>
        dispatch({
          type: 'built',
          version: {
            number: state.versions.length + 1,
            prompt,
            plan,
            createdAt: new Date().toISOString(),
          },
        }),
      STAGE_DELAY_MS.building,
    );
    return () => clearTimeout(timeout);
  }, [stage, prompt, plan, state.versions.length]);

  const answer = (entries: Answer[]) => dispatch({ type: 'answered', answers: entries });

  return { state, dispatch, answer };
};
