import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { UI_COMPONENTS, UI_ICONS, resolveUiImport } from '@studio/daedalus';
import type { Plugin } from 'esbuild';

/**
 * Resolves packages the way the API itself would, whatever the process was started from: the app's
 * `package.json` is at the working directory in development, in tests and in the Docker image.
 */
const appRequire = createRequire(join(process.cwd(), 'package.json'));

/** The UI kit's theme sheet, which also tells us where the kit lives. */
const globalCss = () => appRequire.resolve('@studio/iris/global.css');

export const irisStylesDir = () => dirname(globalCss());
export const irisRoot = () => resolve(irisStylesDir(), '..', '..');

/** The component files a tool may use, so their classes can be found without running them. */
export const uiComponentFiles = (): string[] =>
  Object.keys(UI_COMPONENTS).map((module) =>
    join(irisRoot(), 'src', 'components', `${module}.tsx`),
  );

const globalExpression = (path: string): string => {
  const target = resolveUiImport(path);
  switch (target?.kind) {
    case 'react':
      return 'window.React';
    case 'icons':
      return 'window.__ui.icons';
    case 'utils':
      return 'window.__ui.utils';
    case 'component':
      return `window.__ui.components[${JSON.stringify(target.module)}]`;
    default:
      throw new Error(`"${path}" is not an available import`);
  }
};

/**
 * For a tool's own bundle. The sandbox already holds React and the UI kit (see `runtimeSource`), so every
 * allowed import becomes a read of what is already there and the tool stays small. Anything else is an
 * error, which is also what stops a tool from pulling in a package.
 */
export const toolImportsPlugin: Plugin = {
  name: 'tool-imports',
  setup(build) {
    build.onResolve({ filter: /.*/ }, (args) => {
      if (args.kind === 'entry-point') return undefined;
      if (!resolveUiImport(args.path)) {
        return {
          errors: [
            {
              text: `Cannot import "${args.path}". Only React and the listed UI kit are available.`,
            },
          ],
        };
      }
      return { path: args.path, namespace: 'sandbox-global' };
    });
    build.onLoad({ filter: /.*/, namespace: 'sandbox-global' }, (args) => ({
      contents: `module.exports = ${globalExpression(args.path)};`,
      loader: 'js',
    }));
  },
};

/**
 * For rendering a tool once on the server (evals). Instead of reading the sandbox's globals, the imports
 * lead to the real components, so the tool runs exactly as it would in the browser.
 */
export const smokeImportsPlugin: Plugin = {
  name: 'smoke-imports',
  setup(build) {
    build.onResolve({ filter: /^(@\/(components\/ui\/|lib\/utils)|lucide-react$)/ }, (args) => {
      // The icons module itself imports the real package: let that one through, or it would loop.
      if (args.namespace === 'smoke-icons') return undefined;
      const target = resolveUiImport(args.path);
      if (target?.kind === 'component') {
        return { path: join(irisRoot(), 'src', 'components', `${target.module}.tsx`) };
      }
      if (target?.kind === 'utils') return { path: join(irisRoot(), 'src', 'lib', 'utils.ts') };
      if (target?.kind === 'icons') return { path: 'icons', namespace: 'smoke-icons' };
      return { errors: [{ text: `Cannot import "${args.path}".` }] };
    });
    build.onLoad({ filter: /.*/, namespace: 'smoke-icons' }, () => ({
      contents: `export { ${UI_ICONS.join(', ')} } from 'lucide-react';`,
      loader: 'js',
      resolveDir: irisRoot(),
    }));
  },
};

/** A name for a module's import that is never a reserved word (`switch` is a component file). */
const moduleId = (module: string) => `ui_${module.replace(/-/g, '_')}`;

/** Installs a stylesheet from a script, which the sandbox's content policy allows. */
export const styleInstaller = (css: string, marker: string) =>
  `(function(){var s=document.createElement('style');s.setAttribute(${JSON.stringify(marker)},'');` +
  `s.textContent=${JSON.stringify(css)};document.head.appendChild(s)})();`;

/**
 * React, ReactDOM and the UI kit as one script, which sets `window.React`, `window.__createRoot` and
 * `window.__ui`, and installs the kit's stylesheet. It is one script on purpose: the kit's components and
 * the tool must share one copy of React, or hooks stop working.
 */
export const runtimeSource = (kitCss: string): string => {
  const modules = Object.keys(UI_COMPONENTS);
  return [
    styleInstaller(kitCss, 'data-kit-css'),
    "import * as React from 'react';",
    "import { createRoot } from 'react-dom/client';",
    "import { cn } from '@studio/iris/lib/utils';",
    `import { ${UI_ICONS.join(', ')} } from 'lucide-react';`,
    ...modules.map(
      (module) => `import * as ${moduleId(module)} from '@studio/iris/components/${module}';`,
    ),
    'window.React = React;',
    'window.__createRoot = createRoot;',
    'window.__ui = {',
    '  utils: { cn },',
    `  icons: { ${UI_ICONS.join(', ')} },`,
    '  components: {',
    ...Object.entries(UI_COMPONENTS).map(
      ([module, names]) =>
        `    ${JSON.stringify(module)}: { ${names.map((name) => `${name}: ${moduleId(module)}.${name}`).join(', ')} },`,
    ),
    '  },',
    '};',
  ].join('\n');
};

/** Points every copy of React at the API's own, so the runtime bundles exactly one. */
export const reactAliases = (): Record<string, string> => ({
  react: dirname(appRequire.resolve('react/package.json')),
  'react-dom': dirname(appRequire.resolve('react-dom/package.json')),
});
