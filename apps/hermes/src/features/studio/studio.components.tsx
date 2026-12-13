'use client';

import { Button } from '@studio/iris/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@studio/iris/components/dropdown-menu';
import { ThemeToggle } from '@studio/iris/components/theme-toggle';
import { ToggleGroup, ToggleGroupItem } from '@studio/iris/components/toggle-group';
import {
  ChevronDownIcon,
  GridIcon,
  MonitorIcon,
  PhoneIcon,
  PlusIcon,
  ShareIcon,
  SparklesIcon,
  TabletIcon,
} from '@studio/nike';
import Link from 'next/link';

import { ROUTES } from '@/constants/routes';
import type { Device, Version } from '@/types/studio';

import { STUDIO_TEXT } from './studio.constants';

const DEVICES = [
  { value: 'desktop', label: 'Desktop preview width', Icon: MonitorIcon },
  { value: 'tablet', label: 'Tablet preview width', Icon: TabletIcon },
  { value: 'mobile', label: 'Phone preview width', Icon: PhoneIcon },
] as const;

export const StudioTopBar = ({
  version,
  device,
  onDevice,
  onNew,
  onShare,
}: {
  version?: Version;
  device: Device;
  onDevice: (device: Device) => void;
  onNew: () => void;
  onShare: () => void;
}) => (
  <header className="bg-background/80 relative z-30 flex h-14 shrink-0 items-center gap-2 border-b px-3 backdrop-blur sm:gap-3 sm:px-4">
    <Link href={ROUTES.dashboard} className="flex items-center gap-2.5">
      <div className="from-brand-from to-brand-to shadow-brand-from/30 grid size-8 place-items-center rounded-lg bg-linear-to-br shadow-lg">
        <SparklesIcon className="text-primary-foreground size-4" />
      </div>
      <span className="hidden font-semibold tracking-tight sm:block">{STUDIO_TEXT.appName}</span>
    </Link>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="bg-foreground/5 ml-1">
          <GridIcon className="text-muted-foreground" />
          <span className="max-w-40 truncate sm:max-w-64">
            {version?.plan.title ?? STUDIO_TEXT.appsLabel}
          </span>
          <ChevronDownIcon className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel className="text-muted-foreground text-xs tracking-wider uppercase">
          {STUDIO_TEXT.appsLabel}
        </DropdownMenuLabel>
        {version ? (
          <DropdownMenuItem className="justify-between">
            <span className="truncate">{version.plan.title}</span>
            <span className="text-muted-foreground text-xs">{`v${version.number}`}</span>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem disabled>{STUDIO_TEXT.noApps}</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
    <div className="flex-1" />
    <ToggleGroup
      type="single"
      value={device}
      onValueChange={(value) => value && onDevice(value as Device)}
      aria-label="Preview size"
      className="bg-foreground/5 hidden rounded-lg border p-0.5 lg:flex"
    >
      {DEVICES.map(({ value, label, Icon }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          aria-label={label}
          title={label}
          className="data-[state=on]:bg-foreground/10 data-[state=on]:text-foreground text-muted-foreground size-7 min-w-0 rounded-md p-0"
        >
          <Icon />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
    <Button variant="outline" size="sm" className="bg-foreground/5" onClick={onNew}>
      <PlusIcon />
      <span className="hidden sm:inline">{STUDIO_TEXT.newApp}</span>
    </Button>
    <Button size="sm" disabled={!version} onClick={onShare} className="shadow-primary/25 shadow-lg">
      <ShareIcon />
      <span className="hidden sm:inline">{STUDIO_TEXT.share}</span>
    </Button>
    <ThemeToggle />
  </header>
);
