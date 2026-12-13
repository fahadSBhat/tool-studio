import { createHash } from 'node:crypto';
import type { Issue } from '@studio/daedalus';
import { build } from 'esbuild';
import { kitCss, toolCss } from './agent.tailwind';
import { reactAliases, runtimeSource, styleInstaller, toolImportsPlugin } from './agent.ui-kit';

export type CompileResult = { ok: true; js: string } | { ok: false; issues: Issue[] };

const issue = (message: string, path = 'source'): Issue => ({
  code: 'E_CODE_COMPILE',
  path,
  message,
});

/**
 * Turns the tool's TSX into one browser script that assigns the component to `__tool`. The sandbox page
 * supplies React and the UI kit (see `getRuntime`), so the script stays small, and the Tailwind classes it
 * uses are compiled into a stylesheet that the script installs when it starts.
 */
export async function compileTool(source: string): Promise<CompileResult> {
  let css: string;
  try {
    css = await toolCss(source);
  } catch {
    return { ok: false, issues: [issue('The styles for this tool could not be generated.')] };
  }
  try {
    const result = await build({
      stdin: { contents: source, loader: 'tsx', sourcefile: 'tool.tsx', resolveDir: process.cwd() },
      bundle: true,
      write: false,
      format: 'iife',
      globalName: '__tool',
      platform: 'browser',
      target: 'es2020',
      minify: true,
      jsx: 'transform',
      jsxFactory: 'React.createElement',
      jsxFragment: 'React.Fragment',
      legalComments: 'none',
      logLevel: 'silent',
      banner: { js: styleInstaller(css, 'data-tool-css') },
      plugins: [toolImportsPlugin],
    });
    const js = result.outputFiles[0]?.text;
    if (!js) return { ok: false, issues: [issue('The compiler produced no output.')] };
    return { ok: true, js };
  } catch (error) {
    const errors = (
      error as { errors?: { text: string; location?: { line: number; column: number } | null }[] }
    ).errors;
    if (!errors?.length) {
      return { ok: false, issues: [issue('The component could not be compiled.')] };
    }
    return {
      ok: false,
      issues: errors
        .slice(0, 5)
        .map((entry) =>
          issue(
            entry.text,
            entry.location ? `source:${entry.location.line}:${entry.location.column}` : 'source',
          ),
        ),
    };
  }
}

export type Runtime = { js: string; hash: string };

let runtime: Promise<Runtime> | undefined;

/**
 * React, ReactDOM and the UI kit's components as one script that sets `window.React`,
 * `window.__createRoot` and `window.__ui`. Built once per process. React appears once, on purpose: the
 * kit's components and the tool must share it or hooks break.
 */
export function getRuntime(): Promise<Runtime> {
  runtime ??= kitCss()
    .then((css) =>
      build({
        stdin: {
          contents: runtimeSource(css),
          loader: 'tsx',
          resolveDir: process.cwd(),
        },
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        target: 'es2020',
        minify: true,
        jsx: 'automatic',
        legalComments: 'none',
        logLevel: 'silent',
        alias: reactAliases(),
        define: { 'process.env.NODE_ENV': '"production"' },
      }),
    )
    .then((result) => {
      const js = result.outputFiles[0]?.text ?? '';
      return { js, hash: createHash('sha256').update(js).digest('hex').slice(0, 16) };
    });
  return runtime;
}
