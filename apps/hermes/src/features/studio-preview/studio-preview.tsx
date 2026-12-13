'use client';

import { cn } from '@studio/iris/lib/utils';
import { useEffect, useState } from 'react';

import { ToolRenderer } from '@/features/tool-renderer';
import { ToolSandbox } from '@/features/tool-sandbox';
import type { CompareView, Comparison, Device, FlowStage, Version } from '@/types/studio';

import { BrowserChrome, PreviewEmpty, PreviewLoading } from './studio-preview.components';
import { ComparePreview } from './studio-preview.compare';
import { DEVICE_WIDTH_CLASS, PREVIEW_TEXT, RELOAD_MS } from './studio-preview.constants';

export const StudioPreview = ({
  device,
  active,
  version,
  versions,
  onSelectVersion,
  compare,
  onCompareView,
  onKeep,
  onCloseCompare,
  toolId,
  stage,
}: {
  device: Device;
  active: boolean;
  version?: Version;
  /** Every version of the tool, so the version badge can list them. */
  versions?: Version[];
  onSelectVersion?: (number: number) => void;
  /** Set while two engines' results of one request are shown together. */
  compare?: Comparison | null;
  onCompareView?: (view: CompareView) => void;
  onKeep?: (number: number) => void;
  onCloseCompare?: () => void;
  toolId: string | null;
  stage?: FlowStage;
}) => {
  const [reloading, setReloading] = useState(false);
  const building = stage === 'building';
  const loading = building || reloading;

  useEffect(() => {
    if (!reloading) return;
    const timeout = setTimeout(() => setReloading(false), RELOAD_MS);
    return () => clearTimeout(timeout);
  }, [reloading]);

  return (
    <main
      aria-busy={loading}
      className={cn(
        'bg-background relative min-w-0 flex-1 flex-col lg:flex',
        active ? 'flex' : 'hidden',
      )}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="bg-brand-from/10 animate-float absolute top-10 -left-20 size-72 rounded-full blur-3xl" />
        <div className="bg-brand-to/10 animate-float stagger-back absolute right-0 bottom-0 size-80 rounded-full blur-3xl" />
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col items-center p-3 sm:p-5">
        <div
          className={cn(
            'bg-card flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-xl border shadow-2xl transition-[max-width] duration-500 ease-out',
            DEVICE_WIDTH_CLASS[device],
          )}
        >
          {compare && versions && onCompareView && onKeep && onCloseCompare ? (
            <ComparePreview
              compare={compare}
              versions={versions}
              toolId={toolId}
              onView={onCompareView}
              onKeep={onKeep}
              onClose={onCloseCompare}
            />
          ) : (
            <>
              <BrowserChrome
                address={
                  version
                    ? `tool-${version.number}.preview/v${version.number}`
                    : PREVIEW_TEXT.idleAddress
                }
                badge={version ? `v${version.number}` : undefined}
                versions={versions}
                current={version?.number}
                onSelectVersion={onSelectVersion}
                onReload={() => setReloading(Boolean(version))}
              />
              <div className="relative min-h-0 flex-1">
                {version?.kind === 'SPEC' ? (
                  <ToolRenderer key={version.number} spec={version.spec} toolId={toolId} />
                ) : version ? (
                  <ToolSandbox
                    key={version.number}
                    compiled={version.compiled}
                    toolId={toolId}
                    title={version.plan.title}
                  />
                ) : (
                  <PreviewEmpty />
                )}
                {loading ? (
                  <PreviewLoading
                    label={`${building ? PREVIEW_TEXT.building : PREVIEW_TEXT.reloading}...`}
                  />
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
};
