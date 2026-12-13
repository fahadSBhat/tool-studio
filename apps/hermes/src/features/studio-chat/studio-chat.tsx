'use client';

import { Alert, AlertDescription } from '@studio/iris/components/alert';
import { Button } from '@studio/iris/components/button';
import { cn } from '@studio/iris/lib/utils';
import { CloseIcon } from '@studio/nike';
import { useEffect, useRef, useState } from 'react';

import { BUILD_STEPS, PLAN_STEPS, STEP_SECONDS } from '@/features/studio/studio.constants';
import type { Answer, StudioAction, StudioState, StyleName } from '@/types/studio';

import {
  ChatHero,
  Composer,
  PlanCard,
  QuestionAnswer,
  QuestionsCard,
  RestoredChip,
  ThinkingCard,
  UserBubble,
  VersionCard,
} from './studio-chat.components';
import { CHAT_TEXT } from './studio-chat.constants';

const RESTORED_PREFIX = 'Restored v';

export const StudioChat = ({
  state,
  dispatch,
  onAnswer,
  onRestore,
  onStyle,
  active,
}: {
  state: StudioState;
  dispatch: (action: StudioAction) => void;
  onAnswer: (answers: Answer[]) => void;
  onRestore: (number: number) => void;
  onStyle: (style: StyleName | null) => void;
  active: boolean;
}) => {
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const { flow, versions, current, reviewPlan } = state;
  const latest = versions.at(-1)?.number;
  const refining = versions.length > 0;
  const busy = flow?.stage === 'planning' || flow?.stage === 'building';
  const currentVersion = versions.find((version) => version.number === current);
  const modeLabel = refining
    ? `Refining v${current ?? ''} of "${currentVersion?.plan.title.slice(0, 24) ?? ''}"`
    : 'New tool';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [flow?.stage, flow?.answers.length, versions.length]);

  const submit = (compare = false) => {
    const prompt = text.trim();
    if (!prompt || flow) return;
    dispatch({ type: 'submit', prompt, compare });
    setText('');
  };

  const cancel = () => {
    if (flow) setText(flow.prompt);
    dispatch({ type: 'cancel' });
  };

  const delegate = () => {
    const questions = flow?.questions ?? [];
    onAnswer(
      questions.map((entry) => ({ question: entry.question, answer: CHAT_TEXT.delegateAnswer })),
    );
  };

  return (
    <section
      className={cn(
        'bg-card/40 w-full shrink-0 flex-col border-r lg:flex lg:w-105',
        active ? 'flex' : 'hidden',
      )}
    >
      <div
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        className="flex-1 space-y-4 overflow-y-auto px-4 py-5"
      >
        {versions.length === 0 && !flow ? (
          <ChatHero onPick={setText} />
        ) : (
          <>
            {versions.map((version) => (
              <div key={version.number} className="space-y-4">
                {version.prompt.startsWith(RESTORED_PREFIX) ? (
                  <RestoredChip text={`${version.prompt} as v${version.number}`} />
                ) : (
                  <UserBubble text={version.prompt} />
                )}
                <VersionCard
                  version={version}
                  latest={version.number === latest}
                  viewing={version.number === current}
                  onPreview={() => dispatch({ type: 'preview', number: version.number })}
                  onRestore={() => onRestore(version.number)}
                />
              </div>
            ))}
            {flow ? (
              <>
                <UserBubble text={flow.prompt} />
                {flow.answers.map((answer) => (
                  <QuestionAnswer key={answer.question} answer={answer} />
                ))}
                {flow.stage === 'planning' ? (
                  <ThinkingCard
                    kind="planner"
                    steps={PLAN_STEPS}
                    seconds={flow.seconds}
                    stepSeconds={STEP_SECONDS.planner}
                  />
                ) : null}
                {flow.stage === 'asking' ? (
                  <QuestionsCard
                    questions={flow.questions}
                    onContinue={onAnswer}
                    onDelegate={delegate}
                    onCancel={cancel}
                  />
                ) : null}
                {flow.stage === 'review' && flow.plan ? (
                  <PlanCard
                    plan={flow.plan}
                    tier={flow.tier}
                    metrics={flow.planMetrics}
                    compare={flow.compare}
                    onBuild={() => dispatch({ type: 'approved' })}
                    onCancel={cancel}
                  />
                ) : null}
                {flow.stage === 'building' ? (
                  <ThinkingCard
                    kind="executor"
                    steps={BUILD_STEPS}
                    seconds={flow.seconds}
                    stepSeconds={STEP_SECONDS.executor}
                  />
                ) : null}
              </>
            ) : null}
          </>
        )}
        {state.reply ? (
          <Alert role="status">
            <AlertDescription>{state.reply}</AlertDescription>
          </Alert>
        ) : null}
        {state.error ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="flex items-start justify-between gap-3">
              <span>{state.error}</span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={CHAT_TEXT.dismissError}
                onClick={() => dispatch({ type: 'dismissError' })}
              >
                <CloseIcon />
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        <div ref={endRef} />
      </div>
      <Composer
        value={text}
        onChange={setText}
        onSubmit={() => submit()}
        onSubmitBoth={() => submit(true)}
        disabled={Boolean(flow)}
        busy={Boolean(busy)}
        refining={refining}
        modeLabel={modeLabel}
        reviewPlan={reviewPlan}
        onReviewPlan={(value) => dispatch({ type: 'reviewPlan', value })}
        engine={state.engine}
        onEngine={(engine) => dispatch({ type: 'engine', engine })}
        style={state.style}
        onStyle={onStyle}
      />
    </section>
  );
};
