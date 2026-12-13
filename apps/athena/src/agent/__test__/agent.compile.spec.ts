import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { UI_COMPONENTS, UI_ICONS } from '@studio/daedalus';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { compileTool, getRuntime } from '../agent.compile';
import { kitCss } from '../agent.tailwind';
import { irisRoot, reactAliases } from '../agent.ui-kit';

const good = `import { useState } from 'react';

type Props = { label?: string };

export default function App({ label = 'Count' }: Props) {
  const [n, setN] = useState<number>(0);
  return (
    <>
      <button onClick={() => setN(n + 1)}>{label}: {n}</button>
    </>
  );
}`;

const withKit = `import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Plus } from 'lucide-react';

export default function App() {
  const [n, setN] = useState(0);
  return (
    <Card className={cn('mx-auto max-w-sm', n > 2 && 'border-primary')}>
      <CardContent className="grid grid-cols-7 gap-1 tracking-widest">
        <Button onClick={() => setN(n + 1)} className="bg-primary">
          <Plus /> Add
        </Button>
      </CardContent>
    </Card>
  );
}`;

/** A page just real enough to catch the stylesheets a script installs. */
const fakePage = () => {
  const styles: { attrs: Record<string, string>; textContent: string }[] = [];
  const document = {
    createElement: () => {
      const element = {
        attrs: {} as Record<string, string>,
        textContent: '',
        setAttribute(name: string, value: string) {
          element.attrs[name] = value;
        },
      };
      return element;
    },
    head: { appendChild: (element: (typeof styles)[number]) => styles.push(element) },
  };
  return { styles, document };
};

/** Runs the runtime and then a compiled tool, as the sandbox page does. */
const runInPage = async (js: string) => {
  const runtime = await getRuntime();
  const { styles, document } = fakePage();
  const run = new Function(
    'window',
    'document',
    `${runtime.js}\n${js}\nreturn { win: window, tool: __tool };`,
  );
  const { win, tool } = run({}, document) as {
    win: Record<string, unknown>;
    tool: { default: unknown };
  };
  return { win, tool, styles };
};

describe('compileTool', () => {
  it('compiles TSX with types, hooks and fragments into one script', async () => {
    const result = await compileTool(good);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.js).toContain('__tool');
    expect(result.js).toContain('window.React');
    expect(result.js).not.toContain('from "react"');
    expect(result.js.length).toBeLessThan(5_000);
  });

  it(
    'runs against the runtime and exposes the default component',
    { timeout: 30_000 },
    async () => {
      const result = await compileTool(good);
      if (!result.ok) throw new Error('compile failed');

      const { win, tool } = await runInPage(result.js);

      expect(typeof tool.default).toBe('function');
      expect(typeof (win.React as { useState: unknown }).useState).toBe('function');
      expect(typeof win.__createRoot).toBe('function');
    },
  );

  it('rejects an import other than react, with a useful message', async () => {
    const result = await compileTool(
      `import _ from 'lodash';\nexport default function App() { return <div>{_.join(['a'], ',')}</div>; }`,
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0]).toMatchObject({ code: 'E_CODE_COMPILE' });
    expect(result.issues[0]?.message).toContain('lodash');
  });

  it('reports syntax errors with a line and column', async () => {
    const result = await compileTool(`export default function App() { return <div>; }`);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0]?.path).toMatch(/^source:1:/);
  });

  it('rejects a relative file import', async () => {
    const result = await compileTool(
      `import x from './other';\nexport default function App() { return <div>{x}</div>; }`,
    );

    expect(result.ok).toBe(false);
  });

  it('rejects a component the app has but tools are not offered', async () => {
    const result = await compileTool(
      `import { Popover } from '@/components/ui/popover';\nexport default function App() { return <Popover />; }`,
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0]?.message).toContain('@/components/ui/popover');
  });
});

describe('a tool that uses the UI kit and Tailwind', () => {
  it('compiles, and reads the kit from the sandbox instead of bundling it', async () => {
    const result = await compileTool(withKit);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.js).toContain('window.__ui.components.button');
    expect(result.js).toContain('window.__ui.components.card');
    expect(result.js).toContain('window.__ui.utils');
    expect(result.js).toContain('window.__ui.icons');
    // Radix and the components themselves are in the runtime, not in every tool.
    expect(result.js).not.toContain('radix');
    expect(result.js.length).toBeLessThan(15_000);
  });

  it('carries only the classes it adds, because the kit sheet already has the rest', async () => {
    const result = await compileTool(withKit);
    if (!result.ok) throw new Error('compile failed');

    const { styles } = await runInPage(result.js);
    const toolSheet = styles.find((style) => 'data-tool-css' in style.attrs)?.textContent ?? '';
    const kitSheet = styles.find((style) => 'data-kit-css' in style.attrs)?.textContent ?? '';

    // Classes only this tool uses are in its own sheet...
    expect(toolSheet).toContain('.tracking-widest');
    expect(toolSheet).toContain('.grid-cols-7');
    expect(kitSheet).not.toContain('.grid-cols-7');
    // ...and classes the kit already carries are not repeated.
    expect(toolSheet).not.toContain('.bg-primary{');
    expect(kitSheet).toContain('.bg-primary');
    expect(toolSheet.length).toBeLessThan(kitSheet.length / 3);
  });

  it('uses the theme colours as variables, so light and dark mode need no new CSS', async () => {
    const result = await compileTool(
      `export default function App() { return <p className="text-muted-foreground bg-card/80 border-border text-destructive" />; }`,
    );
    if (!result.ok) throw new Error('compile failed');

    const { styles } = await runInPage(result.js);
    const all = styles.map((style) => style.textContent).join('\n');

    expect(all).toContain('var(--muted-foreground)');
    expect(all).toContain('var(--destructive)');
    expect(all).not.toMatch(/#[0-9a-f]{6}\b/i);
  });

  it('re-themes the page and the kit from data-palette, with the colour variables it needs', async () => {
    const result = await compileTool(
      `import { Button } from '@/components/ui/button';
export default function App() {
  return (
    <div data-palette="amber emerald" className="min-h-dvh bg-background text-foreground">
      <Button>Go</Button>
    </div>
  );
}`,
    );
    if (!result.ok) throw new Error('compile failed');

    const { styles } = await runInPage(result.js);
    const sheet = styles.find((style) => 'data-tool-css' in style.attrs)?.textContent ?? '';

    // The rules for light, for dark, and for the page root (menus and dialogs are drawn outside the tool).
    expect(sheet).toMatch(
      /:root,\[data-palette=amber\\ emerald\]\{[^}]*--primary:var\(--color-amber-600\)/,
    );
    expect(sheet).toMatch(
      /:root\.dark,\.dark \[data-palette=amber\\ emerald\]\{[^}]*--background:var\(--color-emerald-950\)/,
    );
    // The colours they point to are defined in the same sheet, so nothing is left unresolved.
    expect(sheet).toMatch(/--color-amber-600:oklch\(/);
    expect(sheet).toMatch(/--color-emerald-950:oklch\(/);
  });

  it('adds no palette rules to a tool that names none', async () => {
    const result = await compileTool(
      `export default function App() { return <div className="bg-background" />; }`,
    );
    if (!result.ok) throw new Error('compile failed');

    const { styles } = await runInPage(result.js);
    const sheet = styles.map((style) => style.textContent).join('\n');

    expect(sheet).not.toContain('data-palette');
  });

  it('styles a requested palette (golden and green) with dark variants, and lets it override the theme on a kit part', async () => {
    const result = await compileTool(
      `import { Button } from '@/components/ui/button';
export default function App() {
  return (
    <div className="bg-amber-50 dark:bg-emerald-950 text-emerald-800 dark:text-amber-200">
      <Button className="bg-amber-500 hover:bg-amber-600 text-emerald-950">Go</Button>
    </div>
  );
}`,
    );
    if (!result.ok) throw new Error('compile failed');

    const { styles } = await runInPage(result.js);
    const sheet = styles.map((style) => style.textContent).join('\n');

    for (const cls of ['.bg-amber-50', '.text-emerald-800', '.bg-amber-500', '.text-emerald-950']) {
      expect(sheet, cls).toContain(cls);
    }
    expect(sheet).toMatch(/\.dark\\:bg-emerald-950/);
    expect(sheet).toMatch(/\.dark\\:text-amber-200/);
    expect(sheet).toMatch(/\.hover\\:bg-amber-600/);
    // The button resolves bg-primary and bg-amber-500 to one: the later one wins, not both.
    expect(result.js).toContain('bg-amber-500');
  });

  it('does not find a class that is assembled from pieces, which is why the builder is told not to', async () => {
    const result = await compileTool(
      'export default function App({ c }: { c: string }) { return <p className={`tracking-${c}`} />; }',
    );
    if (!result.ok) throw new Error('compile failed');

    const { styles } = await runInPage(result.js);

    expect(styles.map((style) => style.textContent).join('')).not.toContain('.tracking-wide{');
  });
});

describe('getRuntime', () => {
  it('builds React once and gives it a stable hash', { timeout: 30_000 }, async () => {
    const [a, b] = await Promise.all([getRuntime(), getRuntime()]);

    expect(a).toBe(b);
    expect(a.js).toContain('__createRoot');
    expect(a.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(a.js.length).toBeGreaterThan(50_000);
  });

  it('puts the whole UI kit on window.__ui, and nothing the list does not name', async () => {
    const { win, styles } = await runInPage('var __tool = { default: function () {} };');
    const ui = win.__ui as {
      components: Record<string, Record<string, unknown>>;
      utils: Record<string, unknown>;
      icons: Record<string, unknown>;
    };

    expect(Object.keys(ui.components).sort()).toEqual(Object.keys(UI_COMPONENTS).sort());
    for (const [module, names] of Object.entries(UI_COMPONENTS)) {
      expect(Object.keys(ui.components[module] ?? {}).sort()).toEqual([...names].sort());
      for (const name of names) expect(ui.components[module]?.[name]).toBeDefined();
    }
    expect(typeof ui.utils.cn).toBe('function');
    expect(Object.keys(ui.icons).sort()).toEqual([...UI_ICONS].sort());
    expect(styles.some((style) => 'data-kit-css' in style.attrs)).toBe(true);
  });

  it('installs the kit sheet with the base styles and the theme', async () => {
    const sheet = await kitCss();

    expect(sheet).toContain('box-sizing:border-box');
    expect(sheet).toContain('var(--background)');
    expect(sheet).toContain('.bg-primary');
    expect(sheet).toContain('.rounded-md');
  });

  it(
    'holds exactly one copy of React, because two would break hooks',
    { timeout: 30_000 },
    async () => {
      // What React, its JSX runtime (the kit's components use it) and ReactDOM carry in the same build,
      // counted by a marker each of them contains.
      const baseline = await build({
        stdin: {
          contents:
            "import * as R from 'react'; import * as J from 'react/jsx-runtime'; import * as D from 'react-dom/client'; window.R = [R, J, D];",
          resolveDir: process.cwd(),
        },
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        minify: true,
        logLevel: 'silent',
        alias: reactAliases(),
        define: { 'process.env.NODE_ENV': '"production"' },
      });
      const marker = /react\.transitional\.element/g;
      const copies = (text: string) => text.match(marker)?.length ?? 0;
      const expected = copies(baseline.outputFiles[0]?.text ?? '');

      const { js } = await getRuntime();

      expect(expected).toBeGreaterThan(0);
      expect(copies(js)).toBe(expected);
    },
  );
});

describe('the UI kit list matches the real components', () => {
  const componentsDir = join(irisRoot(), 'src', 'components');

  it.each(Object.entries(UI_COMPONENTS))('%s exports what the list says', (module, names) => {
    const file = join(componentsDir, `${module}.tsx`);
    expect(existsSync(file)).toBe(true);
    const source = readFileSync(file, 'utf8');
    for (const name of names) {
      expect(source, `${name} in ${module}.tsx`).toMatch(
        new RegExp(
          `(?:export\\s+(?:const|function)\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b)`,
        ),
      );
    }
  });
});
