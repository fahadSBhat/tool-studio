import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { UI_COMPONENTS, UI_ICONS, resolveUiImport } from '@studio/daedalus';
import type { Plugin } from 'esbuild';

const appRequire = createRequire(join(process.cwd(), 'package.json'));

const globalCss = () => appRequire.resolve('@studio/iris/global.css');

export const irisStylesDir = () => dirname(globalCss());
export const irisRoot = () => resolve(irisStylesDir(), '..', '..');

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

export const smokeImportsPlugin: Plugin = {
  name: 'smoke-imports',
  setup(build) {
    build.onResolve({ filter: /^(@\/(components\/ui\/|lib\/utils)|lucide-react$)/ }, (args) => {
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

const moduleId = (module: string) => `ui_${module.replace(/-/g, '_')}`;

export const styleInstaller = (css: string, marker: string) =>
  `(function(){var s=document.createElement('style');s.setAttribute(${JSON.stringify(marker)},'');` +
  `s.textContent=${JSON.stringify(css)};document.head.appendChild(s)})();`;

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

export const reactAliases = (): Record<string, string> => ({
  react: dirname(appRequire.resolve('react/package.json')),
  'react-dom': dirname(appRequire.resolve('react-dom/package.json')),
});
