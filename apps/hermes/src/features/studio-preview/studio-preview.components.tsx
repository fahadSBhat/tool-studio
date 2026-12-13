'use client';

import { Button } from '@studio/iris/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@studio/iris/components/dropdown-menu';
import { ChevronDownIcon, LockIcon, RefreshIcon, SparklesIcon } from '@studio/nike';

import { ENGINE_LABELS } from '@/features/studio/studio.utility';
import type { Version } from '@/types/studio';

import { PREVIEW_TEXT } from './studio-preview.constants';

const PILL_CLASS = 'bg-primary/15 text-primary rounded-full px-2 py-0.5 text-xs font-medium';

const whenText = (createdAt: string) =>
  new Date(createdAt).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * The version pill. With versions to show it opens a list, newest first, and choosing one previews it.
 * Each row says what that version was asked for, when, and which engine built it.
 */
export const VersionPicker = ({
  versions,
  current,
  onSelect,
}: {
  versions: Version[];
  current: number;
  onSelect: (number: number) => void;
}) => {
  const latest = Math.max(...versions.map((version) => version.number));
  const ordered = [...versions].sort((a, b) => b.number - a.number);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={PREVIEW_TEXT.chooseVersion}
          title={PREVIEW_TEXT.chooseVersion}
          className={`${PILL_CLASS} focus-visible:ring-ring hover:bg-primary/25 flex cursor-pointer items-center gap-1 outline-none focus-visible:ring-2`}
        >
          {`v${current}`}
          <ChevronDownIcon className="size-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="text-muted-foreground text-xs tracking-wider uppercase">
          {PREVIEW_TEXT.versions}
        </DropdownMenuLabel>
        {ordered.map((version) => (
          <DropdownMenuItem
            key={version.number}
            aria-current={version.number === current ? 'true' : undefined}
            className="flex-col items-stretch gap-0.5"
            onSelect={() => onSelect(version.number)}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium">
                {`v${version.number}`}
                {version.number === latest ? (
                  <span className="bg-success/15 text-success rounded-full px-1.5 text-[10px] tracking-wide uppercase">
                    {PREVIEW_TEXT.latest}
                  </span>
                ) : null}
                {version.number === current ? (
                  <span className="bg-primary/15 text-primary rounded-full px-1.5 text-[10px] tracking-wide uppercase">
                    {PREVIEW_TEXT.viewing}
                  </span>
                ) : null}
              </span>
              <span className="text-muted-foreground text-xs">
                {version.metrics ? ENGINE_LABELS[version.metrics.engine] : null}
              </span>
            </span>
            <span className="text-muted-foreground truncate text-xs">{version.prompt}</span>
            <span className="text-muted-foreground text-[11px]">{whenText(version.createdAt)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const BrowserChrome = ({
  address,
  badge,
  versions,
  current,
  onSelectVersion,
  onReload,
}: {
  address: string;
  badge?: string;
  /** All versions of this tool. With them the badge opens a list to switch between. */
  versions?: Version[];
  current?: number;
  onSelectVersion?: (number: number) => void;
  onReload: () => void;
}) => (
  <div className="bg-card flex h-10 shrink-0 items-center gap-3 border-b px-3">
    <div className="flex gap-1.5">
      <i className="bg-destructive/70 size-2.5 rounded-full" />
      <i className="bg-warning/70 size-2.5 rounded-full" />
      <i className="bg-success/70 size-2.5 rounded-full" />
    </div>
    <div className="bg-background/60 text-muted-foreground flex min-w-0 flex-1 items-center gap-2 rounded-md px-3 py-1 text-xs">
      <LockIcon className="text-success size-3 shrink-0" />
      <span className="truncate">{address}</span>
    </div>
    {versions && versions.length > 0 && current !== undefined && onSelectVersion ? (
      <VersionPicker versions={versions} current={current} onSelect={onSelectVersion} />
    ) : badge ? (
      <span className={PILL_CLASS}>{badge}</span>
    ) : null}
    <Button
      variant="ghost"
      size="icon-xs"
      title={PREVIEW_TEXT.reload}
      aria-label={PREVIEW_TEXT.reload}
      onClick={onReload}
    >
      <RefreshIcon />
    </Button>
  </div>
);

export const PreviewEmpty = () => (
  <div className="bg-card absolute inset-0 grid place-items-center p-6 text-center">
    <div className="animate-fade-up max-w-sm">
      <div className="bg-foreground/5 mx-auto mb-4 grid size-14 place-items-center rounded-2xl border">
        <SparklesIcon className="text-primary size-6" />
      </div>
      <h2 className="text-lg font-semibold">{PREVIEW_TEXT.emptyTitle}</h2>
      <p className="text-muted-foreground mt-1 text-sm">{PREVIEW_TEXT.emptyBody}</p>
    </div>
  </div>
);

export const PreviewLoading = ({ label }: { label: string }) => (
  <div aria-hidden="true" className="bg-card absolute inset-0 p-6">
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="shimmer animate-shimmer h-9 w-1/3 rounded-lg" />
      <div className="grid grid-cols-3 gap-3">
        <div className="shimmer animate-shimmer h-20 rounded-xl" />
        <div className="shimmer animate-shimmer stagger-1 h-20 rounded-xl" />
        <div className="shimmer animate-shimmer stagger-3 h-20 rounded-xl" />
      </div>
      <div className="space-y-2.5 pt-2">
        <div className="shimmer animate-shimmer h-10 rounded-lg" />
        <div className="shimmer animate-shimmer stagger-1 h-10 rounded-lg" />
        <div className="shimmer animate-shimmer stagger-2 h-10 rounded-lg" />
        <div className="shimmer animate-shimmer stagger-3 h-10 w-3/4 rounded-lg" />
      </div>
    </div>
    <div className="bg-background/70 absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border px-4 py-2 text-sm backdrop-blur">
      <span className="bg-primary size-2 animate-pulse rounded-full" />
      <span>{label}</span>
    </div>
  </div>
);
