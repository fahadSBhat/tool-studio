'use client';

import { Button } from '@studio/iris/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@studio/iris/components/dialog';
import { Input } from '@studio/iris/components/input';
import { toast } from '@studio/iris/components/toast';
import { ToggleGroup, ToggleGroupItem } from '@studio/iris/components/toggle-group';
import { CheckIcon, CopyIcon, LinkIcon, SpinnerIcon } from '@studio/nike';
import { useState } from 'react';

import { getEnvs } from '@/config';

import {
  COPIED_MS,
  EXPIRY_OPTIONS,
  MAX_EXPIRY_MINUTES,
  MIN_COPY_MS,
  SHARE_TEXT,
  TOKEN_LENGTH,
} from './studio-share.constants';
import { copyText } from './studio-share.utility';

const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(TOKEN_LENGTH)), (byte) =>
    byte.toString(36).padStart(2, '0'),
  )
    .join('')
    .slice(0, TOKEN_LENGTH);

export const StudioShare = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const [expiry, setExpiry] = useState('never');
  const [custom, setCustom] = useState('');
  const [link, setLink] = useState<string>();
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied'>('idle');
  const customMinutes = Number(custom);
  const invalidCustom =
    expiry === 'custom' && !(customMinutes >= 1 && customMinutes <= MAX_EXPIRY_MINUTES);

  const create = () => setLink(`${getEnvs().host}/s/${randomToken()}`);

  const copy = async () => {
    if (!link || copyState === 'copying') return;
    setCopyState('copying');
    // Hold the loading state long enough to be seen, even when the copy is instant.
    const [ok] = await Promise.all([
      copyText(link),
      new Promise((resolve) => setTimeout(resolve, MIN_COPY_MS)),
    ]);
    if (ok) {
      setCopyState('copied');
      toast.success(SHARE_TEXT.copied);
    } else {
      setCopyState('idle');
      toast.error(SHARE_TEXT.copyFailed);
    }
    if (ok) setTimeout(() => setCopyState('idle'), COPIED_MS);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{SHARE_TEXT.title}</DialogTitle>
          <DialogDescription>{SHARE_TEXT.description}</DialogDescription>
        </DialogHeader>
        {link ? (
          <div className="border-success/20 bg-success/10 text-success flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
            <LinkIcon className="size-4 shrink-0" />
            <span>{SHARE_TEXT.active}</span>
          </div>
        ) : null}
        <div>
          <div className="text-muted-foreground mb-1.5 text-xs font-medium tracking-wider uppercase">
            {SHARE_TEXT.expires}
          </div>
          <ToggleGroup
            type="single"
            value={expiry}
            onValueChange={(value) => value && setExpiry(value)}
            aria-label={SHARE_TEXT.expires}
            className="bg-background/40 grid w-full grid-cols-5 rounded-lg border p-1"
          >
            {EXPIRY_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground h-8 rounded-md px-1 text-xs"
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {expiry === 'custom' ? (
            <div className="mt-2 flex items-center gap-2 text-sm">
              <Input
                type="number"
                min={1}
                max={MAX_EXPIRY_MINUTES}
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                aria-label={SHARE_TEXT.customLabel}
                placeholder="90"
                className="w-28"
              />
              <span className="text-muted-foreground">{SHARE_TEXT.customHint}</span>
            </div>
          ) : null}
        </div>
        {link ? (
          <div className="animate-fade-up">
            <div className="flex gap-2">
              <Input
                readOnly
                value={link}
                aria-label={SHARE_TEXT.linkLabel}
                className="min-w-0 flex-1"
              />
              <Button
                variant="secondary"
                onClick={copy}
                disabled={copyState === 'copying'}
                aria-busy={copyState === 'copying'}
                className="w-28"
              >
                {copyState === 'copying' ? (
                  <SpinnerIcon className="animate-spin" />
                ) : copyState === 'copied' ? (
                  <CheckIcon />
                ) : (
                  <CopyIcon />
                )}
                {copyState === 'copying'
                  ? SHARE_TEXT.copying
                  : copyState === 'copied'
                    ? SHARE_TEXT.copied
                    : SHARE_TEXT.copy}
              </Button>
            </div>
            <p className="text-warning mt-2 text-xs">{SHARE_TEXT.demoNote}</p>
          </div>
        ) : null}
        <DialogFooter className="items-center sm:justify-between">
          {link ? (
            <Button variant="ghost" className="text-destructive" onClick={() => setLink(undefined)}>
              {SHARE_TEXT.revoke}
            </Button>
          ) : (
            <span />
          )}
          <Button disabled={invalidCustom} onClick={create}>
            {SHARE_TEXT.create}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
