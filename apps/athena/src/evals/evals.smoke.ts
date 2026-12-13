import { createRequire } from 'node:module';
import { join } from 'node:path';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { smokeImportsPlugin } from '../agent/agent.ui-kit';

export type SmokeResult = { ok: true } | { ok: false; error: string };

/** These stay outside the bundle so the tool and the UI kit's components share the API's one React. */
const SHARED = ['react', 'react/jsx-runtime', 'react-dom'];

/**
 * Renders a code tool once on the server with a fake `toolStore`. It catches components that throw
 * on their first render (a typo in a hook, a missing prop, a UI kit part used outside its parent), which
 * static checks cannot see. The tool's imports lead to the real UI kit components, so it runs as it would
 * in the browser.
 */
export async function renderSmoke(source: string): Promise<SmokeResult> {
  try {
    const bundled = await build({
      stdin: { contents: source, loader: 'tsx', sourcefile: 'tool.tsx', resolveDir: process.cwd() },
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
      target: 'node20',
      jsx: 'transform',
      jsxFactory: 'React.createElement',
      jsxFragment: 'React.Fragment',
      external: SHARED,
      plugins: [smokeImportsPlugin],
      logLevel: 'silent',
    });
    const code = bundled.outputFiles[0]?.text ?? '';
    const module = { exports: {} as { default?: unknown } };
    const toolStore = {
      save: () => Promise.resolve({ id: 'smoke' }),
      list: () => Promise.resolve([]),
      remove: () => Promise.resolve(),
    };
    const appRequire = createRequire(join(process.cwd(), 'package.json'));
    const react = appRequire('react') as typeof import('react');
    const run = new Function('module', 'exports', 'require', 'React', 'toolStore', code);
    run(
      module,
      module.exports,
      (name: string) => (SHARED.includes(name) ? appRequire(name) : undefined),
      react,
      toolStore,
    );
    const App = module.exports.default;
    if (typeof App !== 'function') return { ok: false, error: 'There is no default component' };
    renderToString(createElement(App as () => null));
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message.slice(0, 200) : String(error),
    };
  }
}
