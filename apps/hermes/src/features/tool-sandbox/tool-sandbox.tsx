'use client';

import { useQuery } from '@studio/hephaestus/query';
import { Alert, AlertDescription } from '@studio/iris/components/alert';
import { Skeleton } from '@studio/iris/components/skeleton';
import { useEffect, useMemo, useRef, useState } from 'react';

import {
  deleteRecord,
  getRuntime,
  listRecords,
  saveCodeRecord,
} from '@/features/studio/studio.services';

import { createBridge } from './sandbox.bridge';
import type { BridgeApi } from './sandbox.bridge';
import { buildSandboxDocument } from './sandbox.document';
import { SANDBOX_FLAGS, SANDBOX_TEXT, THEME_VARIABLES } from './tool-sandbox.constants';

/** Reads the app's current theme tokens so the tool matches light and dark mode. */
const readThemeCss = () => {
  const style = getComputedStyle(document.documentElement);
  return THEME_VARIABLES.map((name) => {
    const value = style.getPropertyValue(`--${name}`).trim();
    return value ? `--${name}:${value};` : '';
  }).join('');
};

const readTheme = () => ({
  css: readThemeCss(),
  dark: document.documentElement.classList.contains('dark'),
});

const useTheme = () => {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const next = readTheme();
      setTheme((current) =>
        current.css === next.css && current.dark === next.dark ? current : next,
      );
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return theme;
};

export const ToolSandbox = ({
  compiled,
  toolId,
  title,
}: {
  compiled: string;
  toolId: string | null;
  title: string;
}) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [stopped, setStopped] = useState(false);
  const { css: themeCss, dark } = useTheme();
  const runtime = useQuery({
    queryKey: ['tool-runtime'],
    queryFn: getRuntime,
    staleTime: Infinity,
  });
  const runtimeJs = runtime.data?.js;

  const srcDoc = useMemo(
    () =>
      runtimeJs ? buildSandboxDocument({ runtime: runtimeJs, compiled, themeCss, dark }) : null,
    [runtimeJs, compiled, themeCss, dark],
  );

  useEffect(() => {
    if (!srcDoc || !toolId) return;
    const api: BridgeApi = {
      save: async (data) => {
        const record = await saveCodeRecord(toolId, data);
        return { id: record.id };
      },
      list: async () =>
        (await listRecords(toolId)).items.map((record) => ({
          id: record.id,
          createdAt: record.createdAt,
          authorName: record.authorName,
          data: record.data,
        })),
      remove: async (id) => {
        await deleteRecord(toolId, id);
      },
    };
    const handle = createBridge({
      frameWindow: () => frameRef.current?.contentWindow ?? null,
      api,
      onFlood: () => setStopped(true),
    });
    const listener = (event: MessageEvent) => void handle(event);
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, [srcDoc, toolId]);

  if (runtime.isError) {
    return (
      <div className="absolute inset-0 p-6">
        <Alert variant="destructive">
          <AlertDescription>{SANDBOX_TEXT.runtimeError}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (stopped) {
    return (
      <div className="absolute inset-0 p-6">
        <Alert variant="destructive">
          <AlertDescription>{SANDBOX_TEXT.blocked}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!srcDoc) {
    return (
      <div className="absolute inset-0 space-y-3 p-6" aria-label={SANDBOX_TEXT.loading}>
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  // Scripts and forms only (see SANDBOX_FLAGS): no same-origin, so no cookies, storage or access to this
  // page; no popups or top navigation. The CSP inside the document blocks every network request.
  return (
    <iframe
      ref={frameRef}
      title={`${SANDBOX_TEXT.frameTitle}: ${title}`}
      sandbox={SANDBOX_FLAGS}
      referrerPolicy="no-referrer"
      allow=""
      srcDoc={srcDoc}
      className="bg-background absolute inset-0 size-full border-0"
    />
  );
};
