'use client';

import { Button } from '@studio/iris/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@studio/iris/components/card';
import { Input } from '@studio/iris/components/input';
import { Label } from '@studio/iris/components/label';
import { LockIcon, RefreshIcon, SparklesIcon } from '@studio/nike';
import { useState } from 'react';

import type { Plan } from '@/types/studio';

import { PREVIEW_TEXT } from './studio-preview.constants';

const MONTHS_PER_YEAR = 12;
const PERCENT = 100;

export const BrowserChrome = ({
  address,
  badge,
  onReload,
}: {
  address: string;
  badge?: string;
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
    {badge ? (
      <span className="bg-primary/15 text-primary rounded-full px-2 py-0.5 text-xs font-medium">
        {badge}
      </span>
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

export const DemoTool = ({ plan }: { plan: Plan }) => {
  const [amount, setAmount] = useState(250000);
  const [rate, setRate] = useState(8.5);
  const [months, setMonths] = useState(36);
  const monthlyRate = rate / PERCENT / MONTHS_PER_YEAR;
  const payment =
    monthlyRate === 0
      ? amount / months
      : (amount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));

  return (
    <div className="bg-card absolute inset-0 overflow-y-auto p-6">
      <div className="mx-auto max-w-xl space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{plan.title}</h1>
          <p className="text-muted-foreground text-sm">{PREVIEW_TEXT.demoNote}</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{PREVIEW_TEXT.demoInputs}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="demo-amount">{PREVIEW_TEXT.amount}</Label>
              <Input
                id="demo-amount"
                type="number"
                min={0}
                value={amount}
                onChange={(event) => setAmount(Math.max(0, Number(event.target.value)))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="demo-rate">{PREVIEW_TEXT.rate}</Label>
              <Input
                id="demo-rate"
                type="number"
                min={0}
                step={0.1}
                value={rate}
                onChange={(event) => setRate(Math.max(0, Number(event.target.value)))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="demo-months">{PREVIEW_TEXT.months}</Label>
              <Input
                id="demo-months"
                type="number"
                min={1}
                value={months}
                onChange={(event) => setMonths(Math.max(1, Number(event.target.value)))}
              />
            </div>
          </CardContent>
        </Card>
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex items-baseline justify-between">
            <span className="text-muted-foreground text-sm">{PREVIEW_TEXT.payment}</span>
            <span className="text-3xl font-semibold tabular-nums" data-testid="demo-payment">
              {payment.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
