'use client';

import { Alert, AlertDescription } from '@studio/iris/components/alert';
import { Button } from '@studio/iris/components/button';
import { ToggleGroup, ToggleGroupItem } from '@studio/iris/components/toggle-group';
import { cn } from '@studio/iris/lib/utils';

import { ENGINE_LABELS, formatMetrics } from '@/features/studio/studio.utility';
import { ToolRenderer } from '@/features/tool-renderer';
import { ToolSandbox } from '@/features/tool-sandbox';
import type { CompareView, Comparison, Engine, Version } from '@/types/studio';

import { PREVIEW_TEXT } from './studio-preview.constants';

const ENGINES: Engine[] = ['langgraph', 'adk'];

const VIEWS: { value: CompareView; label: string }[] = [
  { value: 'langgraph', label: ENGINE_LABELS.langgraph },
  { value: 'adk', label: ENGINE_LABELS.adk },
  { value: 'both', label: PREVIEW_TEXT.sideBySide },
];

/** The tool itself, drawn the way the single preview draws it. */
const VersionFrame = ({ version, toolId }: { version: Version; toolId: string | null }) =>
  version.kind === 'SPEC' ? (
    <ToolRenderer key={version.number} spec={version.spec} toolId={toolId} />
  ) : (
    <ToolSandbox
      key={version.number}
      compiled={version.compiled}
      toolId={toolId}
      title={version.plan.title}
    />
  );

const Pane = ({
  engine,
  version,
  failure,
  toolId,
  onKeep,
}: {
  engine: Engine;
  version?: Version;
  failure?: string;
  toolId: string | null;
  onKeep: (number: number) => void;
}) => (
  <section
    aria-label={ENGINE_LABELS[engine]}
    className="bg-background flex min-h-80 min-w-0 flex-col overflow-hidden rounded-lg border"
  >
    <header className="bg-card flex items-center justify-between gap-2 border-b px-3 py-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm font-medium">
          {ENGINE_LABELS[engine]}
          {version ? (
            <span className="bg-primary/15 text-primary rounded-full px-1.5 py-0.5 text-xs">
              {`v${version.number}`}
            </span>
          ) : null}
        </div>
        {version?.metrics ? (
          <p className="text-muted-foreground truncate text-xs">{formatMetrics(version.metrics)}</p>
        ) : null}
      </div>
      {version ? (
        <Button
          size="sm"
          variant="secondary"
          title={PREVIEW_TEXT.keepHint}
          onClick={() => onKeep(version.number)}
        >
          {PREVIEW_TEXT.keep}
        </Button>
      ) : null}
    </header>
    <div className="relative min-h-0 flex-1">
      {version ? (
        <VersionFrame version={version} toolId={toolId} />
      ) : (
        <div className="p-4">
          <Alert variant="destructive">
            <AlertDescription>{`${ENGINE_LABELS[engine]} ${PREVIEW_TEXT.couldNotBuild}${
              failure ? `: ${failure}` : ''
            }`}</AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  </section>
);

/**
 * The two engines' results for one request. The switch shows either engine's result on its own, or both
 * next to each other. Each engine's version is a saved version, so nothing here is lost when you leave.
 */
export const ComparePreview = ({
  compare,
  versions,
  toolId,
  onView,
  onKeep,
  onClose,
}: {
  compare: Comparison;
  versions: Version[];
  toolId: string | null;
  onView: (view: CompareView) => void;
  onKeep: (number: number) => void;
  onClose: () => void;
}) => {
  const shown = compare.view === 'both' ? ENGINES : [compare.view];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="bg-card flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <ToggleGroup
          type="single"
          value={compare.view}
          onValueChange={(value) => value && onView(value as CompareView)}
          aria-label={PREVIEW_TEXT.compareLabel}
          className="bg-foreground/5 rounded-md border p-0.5"
        >
          {VIEWS.map(({ value, label }) => (
            <ToggleGroupItem
              key={value}
              value={value}
              className="data-[state=on]:bg-foreground/10 data-[state=on]:text-foreground text-muted-foreground h-7 min-w-0 rounded px-2.5 text-xs"
            >
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button size="sm" variant="ghost" onClick={onClose}>
          {PREVIEW_TEXT.singleView}
        </Button>
      </div>
      <div
        className={cn(
          'grid min-h-0 flex-1 gap-3 overflow-auto p-3',
          shown.length > 1 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1',
        )}
      >
        {shown.map((engine) => {
          const number = compare.versions[engine];
          return (
            <Pane
              key={engine}
              engine={engine}
              version={versions.find((version) => version.number === number)}
              failure={compare.failed[engine]}
              toolId={toolId}
              onKeep={onKeep}
            />
          );
        })}
      </div>
    </div>
  );
};
