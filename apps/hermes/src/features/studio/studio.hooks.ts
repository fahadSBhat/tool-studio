'use client';

import { useEffect, useReducer } from 'react';

import type { Answer, StyleName } from '@/types/studio';

import {
  compareRefine,
  compareTool,
  createTool,
  planTool,
  refineTool,
  restoreVersion,
} from './studio.services';
import { initialStudioState, studioReducer } from './studio.state';
import {
  comparisonFromApi,
  errorText,
  readStoredStyle,
  styleFromAnswers,
  versionFromApi,
  writeStoredStyle,
} from './studio.utility';

export const useStudioFlow = () => {
  const [state, dispatch] = useReducer(studioReducer, initialStudioState);
  const stage = state.flow?.stage;
  const prompt = state.flow?.prompt;
  const answers = state.flow?.answers;
  const { reviewPlan, engine, style } = state;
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
    planTool(prompt, answers ?? [], toolId, engine, style)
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
  }, [stage, prompt, answers, toolId, engine, style]);
  useEffect(() => {
    // Custom code always needs an explicit yes, even when plan review is switched off.
    if (stage !== 'review' || reviewPlan || flowTier === 'CODE') return;
    dispatch({ type: 'approved' });
  }, [stage, reviewPlan, flowTier]);

  const plan = state.flow?.plan;
  const tier = state.flow?.tier ?? 'SPEC';
  const compare = state.flow?.compare === true;
  useEffect(() => {
    if (stage !== 'building' || !prompt) return;
    let cancelled = false;
    const given = answers ?? [];
    const run = compare
      ? // Both engines build from this one approved plan, so the results are comparable.
        (toolId
          ? compareRefine(toolId, prompt, given, plan, tier, style)
          : compareTool(prompt, given, plan, tier, style)
        ).then((result) => {
          if (cancelled) return;
          const { versions, failed } = comparisonFromApi(result);
          dispatch({ type: 'compared', toolId: result.tool.id, versions, failed });
        })
      : (toolId
          ? refineTool(toolId, prompt, given, plan, tier, engine, style)
          : createTool(prompt, given, plan, tier, engine, style)
        ).then((result) => {
          if (cancelled) return;
          dispatch({ type: 'built', version: versionFromApi(result), toolId: result.tool.id });
        });
    run.catch((error: unknown) => {
      if (cancelled) return;
      dispatch({ type: 'failed', message: errorText(error) });
    });
    return () => {
      cancelled = true;
    };
  }, [stage, prompt, answers, plan, tier, toolId, engine, style, compare]);

  // The style is chosen once and remembered in this browser, so it is read back after the page loads.
  useEffect(() => {
    const saved = readStoredStyle();
    if (saved) dispatch({ type: 'style', style: saved });
  }, []);

  /** Sets the style and remembers it for next time. Null goes back to being asked. */
  const chooseStyle = (next: StyleName | null) => {
    writeStoredStyle(next);
    dispatch({ type: 'style', style: next });
  };

  const answer = (entries: Answer[]) => {
    // Answering the planner's style question is how the style gets chosen: remember it, never ask again.
    const picked = styleFromAnswers(entries);
    if (picked) chooseStyle(picked);
    dispatch({ type: 'answered', answers: entries });
  };

  const restore = (number: number) => {
    if (!toolId) return;
    restoreVersion(toolId, number)
      .then((result) =>
        dispatch({ type: 'built', version: versionFromApi(result), toolId: result.tool.id }),
      )
      .catch((error: unknown) => dispatch({ type: 'failed', message: errorText(error) }));
  };

  /**
   * Keeps one engine's result from a comparison. The newest version is already the tool's current one, so
   * keeping it just ends the comparison; keeping the older one copies it forward as the new latest.
   */
  const keep = (number: number) => {
    const latest = Math.max(...state.versions.map((version) => version.number));
    if (number === latest) dispatch({ type: 'closeCompare' });
    else restore(number);
  };

  return { state, dispatch, answer, restore, keep, chooseStyle };
};
