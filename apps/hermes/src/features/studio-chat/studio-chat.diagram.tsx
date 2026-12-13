'use client';

import { useEffect, useId, useState } from 'react';

import { CHAT_TEXT } from './studio-chat.constants';
import { diagramMarkdown, svgDataUrl } from './studio-chat.utility';

type Drawn = { status: 'loading' } | { status: 'ready'; src: string } | { status: 'failed' };

/** Draws a Mermaid flowchart. It is shown as an image, so nothing in it can run as a script. */
export const PlanDiagram = ({ source }: { source: string }) => {
  const id = `plan-diagram-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [drawn, setDrawn] = useState<Drawn>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    // The parent passes `key={source}`, so a new diagram is a fresh component that starts as loading.
    (async () => {
      const { default: mermaid } = await import('mermaid');
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'neutral',
        // Plain SVG text only, so the picture works as an <img>.
        flowchart: { htmlLabels: false },
      });
      await mermaid.parse(source);
      const { svg } = await mermaid.render(id, source);
      if (!cancelled) setDrawn({ status: 'ready', src: svgDataUrl(svg) });
    })().catch(() => {
      if (!cancelled) setDrawn({ status: 'failed' });
    });
    return () => {
      cancelled = true;
    };
  }, [source, id]);

  return (
    <div className="mt-2">
      {drawn.status === 'ready' ? (
        // eslint-disable-next-line @next/next/no-img-element -- an inline SVG data URL, not a file
        <img
          src={drawn.src}
          alt={CHAT_TEXT.diagramAlt}
          className="bg-background/40 max-h-96 w-full rounded-lg border object-contain object-left p-2"
        />
      ) : null}
      {drawn.status === 'loading' ? (
        <p className="text-muted-foreground text-xs" aria-busy="true">
          {CHAT_TEXT.diagramLoading}
        </p>
      ) : null}
      {drawn.status === 'failed' ? (
        <p className="text-muted-foreground text-xs">{CHAT_TEXT.diagramFailed}</p>
      ) : null}
      <details className="mt-1.5">
        <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs">
          {CHAT_TEXT.diagramSource}
        </summary>
        <pre className="bg-background/40 mt-1 max-w-full overflow-x-auto rounded-lg border p-3 font-mono text-xs leading-snug">
          {diagramMarkdown(source)}
        </pre>
      </details>
    </div>
  );
};
