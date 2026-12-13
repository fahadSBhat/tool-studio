'use client';

import {
  defaultValues,
  evaluateSpec,
  formatValue,
  outputsOf,
  type FieldValue,
  type ToolSpec,
  type Values,
} from '@studio/daedalus';
import { Alert, AlertDescription } from '@studio/iris/components/alert';
import { Button } from '@studio/iris/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@studio/iris/components/card';
import { Skeleton } from '@studio/iris/components/skeleton';
import { TrashIcon } from '@studio/nike';
import { useEffect, useMemo, useRef, useState } from 'react';

import { FieldControl } from './tool-renderer.components';
import { AUTO_SAVE_DELAY_MS, RENDERER_TEXT } from './tool-renderer.constants';
import { useDeleteRecord, useRecords, useSaveRecord } from './tool-renderer.query';
import { recordDetails } from './tool-renderer.utility';

const extraDefaults = (spec: ToolSpec): Values =>
  Object.fromEntries(spec.store.extra.map((field) => [field.key, field.default]));

const readable = (iso: string) => new Date(iso).toLocaleString();

export const ToolRenderer = ({ spec, toolId }: { spec: ToolSpec; toolId: string | null }) => {
  const [values, setValues] = useState<Values>(() => defaultValues(spec));
  const [extra, setExtra] = useState<Values>(() => extraDefaults(spec));
  const stores = spec.store.mode !== 'off' && toolId !== null;
  const outputs = useMemo(() => outputsOf(spec, evaluateSpec(spec, values)), [spec, values]);

  const [open, setOpen] = useState<string | null>(null);
  const records = useRecords(toolId ?? '', stores);
  const save = useSaveRecord(toolId ?? '');
  const remove = useDeleteRecord(toolId ?? '');

  // Auto mode: save once the user has stopped changing inputs, skipping values already saved.
  const lastSaved = useRef<string | null>(null);
  const signature = JSON.stringify(values);
  const { mutate: saveNow } = save;
  useEffect(() => {
    if (!stores || spec.store.mode !== 'auto' || signature === lastSaved.current) return;
    const timeout = setTimeout(() => {
      lastSaved.current = signature;
      saveNow({ inputs: values, extra });
    }, AUTO_SAVE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [stores, spec.store.mode, signature, values, extra, saveNow]);

  const setValue = (key: string, value: FieldValue) =>
    setValues((current) => ({ ...current, [key]: value }));
  const setExtraValue = (key: string, value: FieldValue) =>
    setExtra((current) => ({ ...current, [key]: value }));

  return (
    <div className="bg-card absolute inset-0 overflow-y-auto p-6">
      <div className="mx-auto max-w-xl space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{spec.title}</h1>
          {spec.tagline ? <p className="text-muted-foreground text-sm">{spec.tagline}</p> : null}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{RENDERER_TEXT.inputs}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {spec.fields.map((field) => (
              <FieldControl
                key={field.key}
                field={field}
                value={values[field.key]}
                onChange={(value) => setValue(field.key, value)}
              />
            ))}
          </CardContent>
        </Card>

        <Card className="border-primary/30 bg-primary/5">
          <CardHeader>
            <CardTitle className="text-base">{RENDERER_TEXT.results}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {spec.display.map((entry) => (
              <div key={entry.key} className="flex items-baseline justify-between gap-3">
                <span className="text-muted-foreground text-sm">{entry.label}</span>
                <span
                  data-testid={`result-${entry.key}`}
                  className={
                    entry.emphasis
                      ? 'text-3xl font-semibold tabular-nums'
                      : 'text-lg font-medium tabular-nums'
                  }
                >
                  {formatValue(outputs[entry.key], entry)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        {stores ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {spec.store.label ?? RENDERER_TEXT.savedTitle}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {spec.store.mode === 'manual' ? (
                <div className="space-y-3">
                  {spec.store.extra.map((field) => (
                    <FieldControl
                      key={field.key}
                      field={field}
                      value={extra[field.key]}
                      onChange={(value) => setExtraValue(field.key, value)}
                    />
                  ))}
                  <Button
                    disabled={save.isPending}
                    onClick={() => save.mutate({ inputs: values, extra })}
                  >
                    {save.isPending ? RENDERER_TEXT.saving : RENDERER_TEXT.save}
                  </Button>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">{RENDERER_TEXT.savedAuto}</p>
              )}

              {save.isError ? (
                <Alert variant="destructive">
                  <AlertDescription>{RENDERER_TEXT.saveError}</AlertDescription>
                </Alert>
              ) : null}

              {records.isPending ? <Skeleton className="h-12 w-full" /> : null}
              {records.isError ? (
                <Alert variant="destructive">
                  <AlertDescription>{RENDERER_TEXT.savedError}</AlertDescription>
                </Alert>
              ) : null}
              {records.data && records.data.items.length === 0 ? (
                <p className="text-muted-foreground text-sm">{RENDERER_TEXT.savedEmpty}</p>
              ) : null}
              <ul className="divide-y">
                {records.data?.items.map((record) => {
                  const saved = (record.data.outputs ?? {}) as Record<string, number | null>;
                  return (
                    <li key={record.id} className="flex items-start justify-between gap-3 py-2">
                      <div className="min-w-0 flex-1 text-sm">
                        <button
                          type="button"
                          aria-expanded={open === record.id}
                          aria-controls={`record-${record.id}`}
                          title={
                            open === record.id
                              ? RENDERER_TEXT.hideDetails
                              : RENDERER_TEXT.showDetails
                          }
                          onClick={() => setOpen(open === record.id ? null : record.id)}
                          className="focus-visible:ring-ring hover:bg-muted/50 -mx-2 block w-[calc(100%+1rem)] rounded-md px-2 py-1 text-left focus-visible:ring-2 focus-visible:outline-none"
                        >
                          <span className="block font-medium">
                            {spec.display
                              .slice(0, 2)
                              .map((entry) => formatValue(saved[entry.key], entry))
                              .join(' · ')}
                          </span>
                          <span className="text-muted-foreground block text-xs">
                            {`${record.authorName} · ${readable(record.createdAt)} · v${record.versionNumber}`}
                          </span>
                        </button>
                        {open === record.id ? (
                          <div id={`record-${record.id}`} className="mt-2 space-y-3">
                            {recordDetails(spec, record.data).map((group) => (
                              <div key={group.title}>
                                <div className="text-muted-foreground mb-1 text-xs font-medium tracking-wider uppercase">
                                  {group.title}
                                </div>
                                <dl className="space-y-1">
                                  {group.rows.map((row) => (
                                    <div key={row.label} className="flex justify-between gap-3">
                                      <dt className="text-muted-foreground">{row.label}</dt>
                                      <dd className="text-right tabular-nums">{row.value}</dd>
                                    </div>
                                  ))}
                                </dl>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={RENDERER_TEXT.delete}
                        title={RENDERER_TEXT.delete}
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(record.id)}
                      >
                        <TrashIcon />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
};
