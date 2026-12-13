import { createHash } from 'node:crypto';
import type { Issue } from '@studio/daedalus';
import { build } from 'esbuild';
import type { Plugin } from 'esbuild';

/** `import ... from 'react'` is the only import a tool may make; it is bound to the runtime's global. */
const reactOnly: Plugin = {
  name: 'react-only',
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /.*/ }, (args) => {
      if (args.kind === 'entry-point') return undefined;
      if (args.path === 'react') return { path: 'react', namespace: 'react-global' };
      return { errors: [{ text: `Cannot import "${args.path}". Only "react" is available.` }] };
    });
    pluginBuild.onLoad({ filter: /.*/, namespace: 'react-global' }, () => ({
      contents: 'module.exports = window.React;',
      loader: 'js',
    }));
  },
};

export type CompileResult = { ok: true; js: string } | { ok: false; issues: Issue[] };

/**
 * Turns the tool's TSX into one browser script that assigns the component to `__tool`.
 * The sandbox page supplies `window.React`, so the script stays small.
 */
export async function compileTool(source: string): Promise<CompileResult> {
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
      plugins: [reactOnly],
    });
    const js = result.outputFiles[0]?.text;
    if (!js) {
      return {
        ok: false,
        issues: [
          { code: 'E_CODE_COMPILE', path: 'source', message: 'The compiler produced no output.' },
        ],
      };
    }
    return { ok: true, js };
  } catch (error) {
    const errors = (
      error as { errors?: { text: string; location?: { line: number; column: number } | null }[] }
    ).errors;
    if (!errors?.length) {
      return {
        ok: false,
        issues: [
          {
            code: 'E_CODE_COMPILE',
            path: 'source',
            message: 'The component could not be compiled.',
          },
        ],
      };
    }
    return {
      ok: false,
      issues: errors.slice(0, 5).map((entry) => ({
        code: 'E_CODE_COMPILE',
        path: entry.location ? `source:${entry.location.line}:${entry.location.column}` : 'source',
        message: entry.text,
      })),
    };
  }
}

export type Runtime = { js: string; hash: string };

let runtime: Promise<Runtime> | undefined;

/** React and ReactDOM as one script that sets `window.React` and `window.__createRoot`. Built once per process. */
export function getRuntime(): Promise<Runtime> {
  runtime ??= build({
    stdin: {
      contents: [
        "import * as React from 'react';",
        "import { createRoot } from 'react-dom/client';",
        'window.React = React;',
        'window.__createRoot = createRoot;',
      ].join('\n'),
      loader: 'js',
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    legalComments: 'none',
    logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"' },
  }).then((result) => {
    const js = result.outputFiles[0]?.text ?? '';
    return { js, hash: createHash('sha256').update(js).digest('hex').slice(0, 16) };
  });
  return runtime;
}
