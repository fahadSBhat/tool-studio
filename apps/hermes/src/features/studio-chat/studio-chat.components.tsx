'use client';

import { Alert, AlertDescription } from '@studio/iris/components/alert';
import { Button } from '@studio/iris/components/button';
import { Checkbox } from '@studio/iris/components/checkbox';
import { Input } from '@studio/iris/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@studio/iris/components/select';
import { Textarea } from '@studio/iris/components/textarea';
import { ToggleGroup, ToggleGroupItem } from '@studio/iris/components/toggle-group';
import { cn } from '@studio/iris/lib/utils';
import {
  CheckIcon,
  EyeIcon,
  RefreshIcon,
  SendIcon,
  SparklesIcon,
  SpinnerIcon,
  UndoIcon,
} from '@studio/nike';
import { useState, type KeyboardEvent, type ReactNode } from 'react';

import { STYLE_NAMES } from '@/features/studio/studio.constants';
import { SUGGESTIONS } from '@/features/studio/studio.suggestions';
import { ENGINE_LABELS, formatMetrics } from '@/features/studio/studio.utility';
import type {
  Answer,
  Engine,
  Plan,
  Question,
  RunMetrics,
  StyleName,
  Tier,
  Version,
} from '@/types/studio';

import { CHAT_TEXT, COMPOSER_MAX_LENGTH } from './studio-chat.constants';
import { PlanDiagram } from './studio-chat.diagram';
import { splitOption } from './studio-chat.utility';

type AgentKind = 'planner' | 'executor';

const TONE: Record<AgentKind, string> = {
  planner: 'border-primary/20 bg-primary/5',
  executor: 'border-success/20 bg-success/5',
};

const TAG_TONE: Record<AgentKind, string> = {
  planner: 'bg-primary/15 text-primary',
  executor: 'bg-success/15 text-success',
};

const BAR_TONE: Record<AgentKind, string> = {
  planner: 'from-brand-from to-brand-to',
  executor: 'from-success to-info',
};

export const UserBubble = ({ text }: { text: string }) => (
  <div className="animate-fade-up flex justify-end">
    <div className="bg-primary text-primary-foreground max-w-5/6 rounded-2xl rounded-br-md px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap">
      {text}
    </div>
  </div>
);

export const AgentAvatar = () => (
  <div className="from-brand-from to-brand-to grid size-7 shrink-0 place-items-center rounded-lg bg-linear-to-br">
    <SparklesIcon className="text-primary-foreground size-3.5" />
  </div>
);

export const AgentTag = ({ kind }: { kind: AgentKind }) => (
  <span
    className={cn(
      'rounded-full px-1.5 py-0.5 text-xs font-medium tracking-wide uppercase',
      TAG_TONE[kind],
    )}
  >
    {kind}
  </span>
);

export const AgentCard = ({
  kind,
  className,
  children,
}: {
  kind: AgentKind;
  className?: string;
  children: ReactNode;
}) => (
  <div className="animate-fade-up flex gap-2.5">
    <AgentAvatar />
    <div
      className={cn('min-w-0 flex-1 rounded-2xl rounded-tl-md border p-3', TONE[kind], className)}
    >
      {children}
    </div>
  </div>
);

export const QuestionAnswer = ({ answer }: { answer: Answer }) => (
  <div className="animate-fade-up space-y-1">
    <div className="text-muted-foreground text-xs">{answer.question}</div>
    <UserBubble text={answer.answer} />
  </div>
);

export const ThinkingCard = ({
  kind,
  steps,
  seconds,
  stepSeconds,
}: {
  kind: AgentKind;
  steps: readonly string[];
  seconds: number;
  stepSeconds: number;
}) => {
  const active = Math.min(steps.length - 1, Math.floor(seconds / stepSeconds));

  return (
    <AgentCard kind={kind}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <AgentTag kind={kind} />
          <span>{kind === 'planner' ? CHAT_TEXT.planning : CHAT_TEXT.building}</span>
          <span className="flex gap-0.5">
            {[0, 1, 2].map((index) => (
              <i
                key={index}
                className={cn(
                  'bg-muted-foreground animate-dots inline-block size-1 rounded-full',
                  index === 1 && 'stagger-1',
                  index === 2 && 'stagger-2',
                )}
              />
            ))}
          </span>
        </div>
        <span className="text-muted-foreground text-xs tabular-nums">{seconds}s</span>
      </div>
      <ul className="mt-3 space-y-2">
        {steps.map((step, index) => (
          <li
            key={step}
            className={cn(
              'flex items-center gap-2.5 text-xs',
              index < active && 'text-muted-foreground',
              index === active && 'text-foreground',
              index > active && 'text-muted-foreground/70',
            )}
          >
            <span
              className={cn(
                'grid size-4 place-items-center rounded-full transition-all',
                index < active && 'bg-success/20 text-success',
                index === active && 'bg-primary/20',
                index > active && 'bg-foreground/5',
              )}
            >
              {index < active ? <CheckIcon className="size-3" /> : null}
              {index === active ? (
                <i className="bg-primary size-1.5 animate-pulse rounded-full" />
              ) : null}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ul>
      <div className="bg-foreground/10 relative mt-3 h-1 overflow-hidden rounded-full">
        <div
          className={cn(
            'animate-bar absolute inset-y-0 w-1/3 rounded-full bg-linear-to-r',
            BAR_TONE[kind],
          )}
        />
      </div>
    </AgentCard>
  );
};

const Bullets = ({ items, tone }: { items: string[]; tone?: string }) => (
  <ul className={cn('space-y-1 text-sm', tone ?? 'text-foreground')}>
    {items.map((item) => (
      <li key={item} className="flex gap-2">
        <span className="mt-2 size-1 shrink-0 rounded-full bg-current opacity-60" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="mt-3">
    <div className="text-muted-foreground mb-1 text-xs font-medium tracking-wider uppercase">
      {title}
    </div>
    {children}
  </div>
);

export const PlanBody = ({ plan }: { plan: Plan }) => (
  <div>
    <p className="text-muted-foreground mt-1 text-sm">{plan.summary}</p>
    <Section title={CHAT_TEXT.willDo}>
      <Bullets items={plan.features} />
    </Section>
    {plan.fields.length ? (
      <Section title={CHAT_TEXT.fields}>
        <div className="flex flex-wrap gap-1.5">
          {plan.fields.map((field) => (
            <span key={field} className="bg-foreground/5 rounded-md px-2 py-0.5 text-xs">
              {field}
            </span>
          ))}
        </div>
      </Section>
    ) : null}
    <Section title={CHAT_TEXT.layout}>
      <p className="text-muted-foreground text-sm">{plan.layout}</p>
      {plan.sketch?.trim() ? (
        <pre
          aria-label={CHAT_TEXT.sketchLabel}
          className="bg-background/40 text-foreground mt-2 max-w-full overflow-x-auto rounded-lg border p-3 font-mono text-xs leading-snug"
        >
          {plan.sketch.trim()}
        </pre>
      ) : null}
    </Section>
    {plan.diagram?.trim() ? (
      <Section title={CHAT_TEXT.flow}>
        <PlanDiagram key={plan.diagram} source={plan.diagram} />
      </Section>
    ) : null}
    {plan.assumptions.length ? (
      <div className="border-warning/25 bg-warning/10 mt-3 rounded-lg border p-2.5">
        <div className="text-warning mb-1 text-xs font-medium tracking-wider uppercase">
          {CHAT_TEXT.assumed}
        </div>
        <Bullets items={plan.assumptions} tone="text-foreground" />
      </div>
    ) : null}
  </div>
);

export const QuestionsCard = ({
  questions,
  onContinue,
  onDelegate,
  onCancel,
}: {
  questions: Question[];
  onContinue: (answers: Answer[]) => void;
  onDelegate: () => void;
  onCancel: () => void;
}) => {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const answered = questions
    .map((entry) => ({ question: entry.question, answer: (draft[entry.id] ?? '').trim() }))
    .filter((entry) => entry.answer);

  return (
    <AgentCard kind="planner">
      <div className="flex items-center gap-2">
        <AgentTag kind="planner" />
        <span className="text-sm font-medium">{CHAT_TEXT.questionsTitle}</span>
      </div>
      <p className="text-muted-foreground mt-1 text-xs">{CHAT_TEXT.questionsHint}</p>
      {questions.map((entry) => (
        <div key={entry.id} className="mt-3">
          <div className="text-sm font-medium">{entry.question}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {entry.options.map((option) => {
              const [name, description] = splitOption(option);
              return (
                <Button
                  key={option}
                  type="button"
                  size="sm"
                  variant={draft[entry.id] === option ? 'secondary' : 'outline'}
                  aria-pressed={draft[entry.id] === option}
                  onClick={() => setDraft((current) => ({ ...current, [entry.id]: option }))}
                  className={
                    description
                      ? 'h-auto flex-col items-start gap-0.5 rounded-lg px-3 py-2 text-left whitespace-normal'
                      : 'rounded-full'
                  }
                >
                  <span>{name}</span>
                  {description ? (
                    <span className="text-muted-foreground text-xs font-normal">{description}</span>
                  ) : null}
                </Button>
              );
            })}
          </div>
          <Input
            aria-label={entry.question}
            maxLength={300}
            placeholder={CHAT_TEXT.answerPlaceholder}
            value={draft[entry.id] ?? ''}
            onChange={(event) =>
              setDraft((current) => ({ ...current, [entry.id]: event.target.value }))
            }
            className="bg-background/40 mt-2 h-8"
          />
        </div>
      ))}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={!answered.length} onClick={() => onContinue(answered)}>
          {CHAT_TEXT.continue}
        </Button>
        <Button size="sm" variant="secondary" onClick={onDelegate}>
          {CHAT_TEXT.delegate}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {CHAT_TEXT.cancel}
        </Button>
      </div>
    </AgentCard>
  );
};

/** One muted line with what a run cost, so two engines can be compared on the same request. */
const MetricsLine = ({ label, metrics }: { label: string; metrics?: RunMetrics }) =>
  metrics ? (
    <p className="text-muted-foreground mt-2 text-xs">{`${label}: ${formatMetrics(metrics)}`}</p>
  ) : null;

export const PlanCard = ({
  plan,
  tier,
  metrics,
  compare,
  onBuild,
  onCancel,
}: {
  plan: Plan;
  tier?: Tier;
  metrics?: RunMetrics;
  /** Building will use both engines, so the button says so. */
  compare?: boolean;
  onBuild: () => void;
  onCancel: () => void;
}) => (
  <AgentCard kind="planner">
    <div className="flex items-center gap-2">
      <AgentTag kind="planner" />
      <span className="text-sm font-medium">{`${CHAT_TEXT.planTitle} ${plan.title}`}</span>
    </div>
    <PlanBody plan={plan} />
    <MetricsLine label="Plan" metrics={metrics} />
    {tier === 'CODE' ? (
      <Alert className="mt-3">
        <AlertDescription>{CHAT_TEXT.codeNotice}</AlertDescription>
      </Alert>
    ) : null}
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={onBuild}>
        {compare ? CHAT_TEXT.buildBoth : CHAT_TEXT.build}
      </Button>
      <Button size="sm" variant="ghost" onClick={onCancel}>
        {CHAT_TEXT.cancel}
      </Button>
    </div>
  </AgentCard>
);

export const VersionCard = ({
  version,
  latest,
  viewing,
  onPreview,
  onRestore,
}: {
  version: Version;
  latest: boolean;
  viewing: boolean;
  onPreview: () => void;
  onRestore: () => void;
}) => (
  <div className="animate-fade-up flex gap-2.5">
    <AgentAvatar />
    <div className="bg-foreground/5 min-w-0 flex-1 rounded-2xl rounded-tl-md border p-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">{`Version ${version.number} ready`}</span>
        {latest ? (
          <span className="bg-success/15 text-success rounded-full px-1.5 py-0.5 text-xs font-medium tracking-wide uppercase">
            latest
          </span>
        ) : null}
        {viewing ? (
          <span className="bg-primary/15 text-primary rounded-full px-1.5 py-0.5 text-xs font-medium tracking-wide uppercase">
            viewing
          </span>
        ) : null}
      </div>
      <div className="text-muted-foreground mt-0.5 text-xs">
        {new Date(version.createdAt).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}
      </div>
      <details className="mt-2">
        <summary className="text-primary cursor-pointer text-xs font-medium">
          {`Plan: ${version.plan.title}`}
        </summary>
        <PlanBody plan={version.plan} />
      </details>
      <MetricsLine label="Build" metrics={version.metrics} />
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {viewing ? null : (
          <Button size="sm" variant="secondary" onClick={onPreview}>
            <EyeIcon />
            {CHAT_TEXT.previewAction}
          </Button>
        )}
        {latest ? null : (
          <Button size="sm" variant="ghost" onClick={onRestore}>
            <UndoIcon />
            {CHAT_TEXT.restore}
          </Button>
        )}
      </div>
    </div>
  </div>
);

export const RestoredChip = ({ text }: { text: string }) => (
  <div className="animate-fade-up flex justify-center">
    <span className="bg-foreground/5 text-muted-foreground rounded-full border px-3 py-1 text-xs">
      {text}
    </span>
  </div>
);

export const ChatHero = ({ onPick }: { onPick: (text: string) => void }) => (
  <div className="animate-fade-up pt-6 text-center">
    <div className="from-brand-from to-brand-to shadow-brand-from/30 mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-linear-to-br shadow-lg">
      <SparklesIcon className="text-primary-foreground size-6" />
    </div>
    <h2 className="text-xl font-semibold tracking-tight">{CHAT_TEXT.heroTitle}</h2>
    <p className="text-muted-foreground mx-auto mt-1 max-w-xs text-sm">{CHAT_TEXT.heroBody}</p>
    <div className="mt-5 space-y-2 text-left">
      {SUGGESTIONS.map((suggestion, index) => (
        <Button
          key={suggestion}
          type="button"
          variant="outline"
          onClick={() => onPick(suggestion)}
          className={cn(
            'animate-fade-up h-auto w-full justify-start px-3.5 py-2.5 text-left font-normal whitespace-normal',
            index === 0 && 'stagger-1',
            index === 1 && 'stagger-2',
            index === 2 && 'stagger-3',
            index === 3 && 'stagger-4',
          )}
        >
          {suggestion}
        </Button>
      ))}
    </div>
  </div>
);

const ASK = 'ask';

/**
 * The visual style for new custom tools. Pick one and the planner stops asking; "Ask me" goes back to being
 * asked. Choosing a style when the planner asks has the same effect.
 */
export const StylePicker = ({
  style,
  onStyle,
  disabled,
}: {
  style: StyleName | null;
  onStyle: (style: StyleName | null) => void;
  disabled?: boolean;
}) => (
  <Select
    value={style ?? ASK}
    onValueChange={(value) => onStyle(value === ASK ? null : (value as StyleName))}
    disabled={disabled}
  >
    <SelectTrigger
      size="sm"
      aria-label={CHAT_TEXT.styleLabel}
      title={CHAT_TEXT.styleHint}
      className="h-7 gap-1 rounded-md px-2 text-xs"
    >
      <SelectValue>{`${CHAT_TEXT.styleLabel}: ${style ?? CHAT_TEXT.styleAsk}`}</SelectValue>
    </SelectTrigger>
    <SelectContent align="end">
      <SelectItem value={ASK}>{CHAT_TEXT.styleAsk}</SelectItem>
      {STYLE_NAMES.map((name) => (
        <SelectItem key={name} value={name}>
          {name}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

export const Composer = ({
  value,
  onChange,
  onSubmit,
  onSubmitBoth,
  disabled,
  busy,
  refining,
  modeLabel,
  reviewPlan,
  onReviewPlan,
  engine,
  onEngine,
  style,
  onStyle,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  /** Build the same request with both engines and compare the results. */
  onSubmitBoth: () => void;
  disabled: boolean;
  busy: boolean;
  refining: boolean;
  modeLabel: string;
  reviewPlan: boolean;
  onReviewPlan: (value: boolean) => void;
  engine: Engine;
  onEngine: (engine: Engine) => void;
  style: StyleName | null;
  onStyle: (style: StyleName | null) => void;
}) => {
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const send = event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing;
    if (!send) return;
    event.preventDefault();
    onSubmit();
  };
  const label = busy ? CHAT_TEXT.working : refining ? CHAT_TEXT.refine : CHAT_TEXT.generate;

  return (
    <div className="border-t p-3">
      <div className="bg-card focus-within:border-primary/60 focus-within:ring-primary/10 rounded-2xl border p-2 shadow-lg transition focus-within:ring-4">
        <div className="flex items-center justify-between px-2 pt-0.5 pb-1">
          <span className="text-primary flex items-center gap-1.5 text-xs font-medium">
            {refining ? (
              <RefreshIcon className="size-3.5" />
            ) : (
              <SparklesIcon className="size-3.5" />
            )}
            {modeLabel}
          </span>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <StylePicker style={style} onStyle={onStyle} disabled={disabled} />
            <ToggleGroup
              type="single"
              value={engine}
              onValueChange={(next) => next && onEngine(next as Engine)}
              disabled={disabled}
              aria-label={CHAT_TEXT.engineLabel}
              title={disabled ? CHAT_TEXT.engineLocked : CHAT_TEXT.engineLabel}
              className="bg-foreground/5 rounded-md border p-0.5"
            >
              {(Object.keys(ENGINE_LABELS) as Engine[]).map((key) => (
                <ToggleGroupItem
                  key={key}
                  value={key}
                  className="data-[state=on]:bg-foreground/10 data-[state=on]:text-foreground text-muted-foreground h-6 min-w-0 rounded px-2 text-xs"
                >
                  {ENGINE_LABELS[key]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <label className="text-muted-foreground flex cursor-pointer items-center gap-1.5 text-xs">
              <Checkbox
                checked={reviewPlan}
                onCheckedChange={(checked) => onReviewPlan(checked === true)}
              />
              {CHAT_TEXT.reviewPlan}
            </label>
          </div>
        </div>
        <Textarea
          rows={2}
          maxLength={COMPOSER_MAX_LENGTH}
          value={value}
          disabled={disabled}
          onKeyDown={onKeyDown}
          onChange={(event) => onChange(event.target.value)}
          aria-label={CHAT_TEXT.promptLabel}
          placeholder={refining ? CHAT_TEXT.refinePlaceholder : CHAT_TEXT.newPlaceholder}
          className="max-h-48 min-h-0 resize-none border-0 bg-transparent px-2 py-1 leading-relaxed shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <div className="flex items-center justify-between px-1 pt-1">
          <span className="text-muted-foreground text-xs">
            <kbd className="bg-foreground/5 rounded px-1">Enter</kbd> to send ·{' '}
            <kbd className="bg-foreground/5 rounded px-1">Shift+Enter</kbd> new line
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={disabled || !value.trim()}
              title={CHAT_TEXT.bothHint}
              onClick={onSubmitBoth}
            >
              {refining ? CHAT_TEXT.refineBoth : CHAT_TEXT.generateBoth}
            </Button>
            <Button size="sm" disabled={disabled || !value.trim()} onClick={onSubmit}>
              {busy ? <SpinnerIcon className="animate-spin" /> : <SendIcon />}
              {label}
            </Button>
          </div>
        </div>
      </div>
      <p className="text-muted-foreground mt-2 px-1 text-xs leading-snug">{CHAT_TEXT.privacy}</p>
    </div>
  );
};
