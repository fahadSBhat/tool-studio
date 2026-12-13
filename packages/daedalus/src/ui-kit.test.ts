import { describe, expect, it } from 'vitest';

import { scanCode } from './code.ts';
import {
  PALETTE_COLOURS,
  UI_COMPONENTS,
  UI_ICONS,
  paletteCss,
  paletteGuide,
  paletteOf,
  resolveUiImport,
  uiKitGuide,
} from './ui-kit.ts';

const app = (imports: string, body = 'return <div />;') =>
  `${imports}\nexport default function App() {\n${body}\n}`;

const issues = (source: string) => scanCode(source, null);
const codes = (source: string) => issues(source).map((issue) => issue.code);
const messages = (source: string) => issues(source).map((issue) => issue.message);

describe('imports a tool may use', () => {
  it('accepts React, the helper, icons and the listed components', () => {
    const source = app(
      [
        "import { useState, useEffect } from 'react';",
        "import type { ReactNode } from 'react';",
        "import { Button } from '@/components/ui/button';",
        "import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';",
        "import { cn } from '@/lib/utils';",
        "import { Plus, Trash2, Check } from 'lucide-react';",
      ].join('\n'),
    );

    expect(issues(source)).toEqual([]);
  });

  it('accepts an import list spread over several lines, and renamed imports', () => {
    const source = app(`import {
  Select,
  SelectContent,
  SelectItem as Item,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';`);

    expect(issues(source)).toEqual([]);
  });

  it('refuses a package or file that is not on the list, and says what is allowed', () => {
    const [issue] = issues(app("import _ from 'lodash';"));

    expect(issue?.code).toBe('E_CODE_IMPORT');
    expect(issue?.message).toContain('Cannot import "lodash"');
    expect(issue?.message).toContain("'@/components/ui/<name>'");
  });

  it('refuses a component that exists in the app but is not offered to tools', () => {
    expect(messages(app("import { Popover } from '@/components/ui/popover';"))).toEqual([
      expect.stringContaining('Cannot import "@/components/ui/popover"'),
    ]);
    expect(codes(app("import { Toaster } from '@/components/ui/toast';"))).toEqual([
      'E_CODE_IMPORT',
    ]);
  });

  it('refuses a style sheet or any import made only for its side effects', () => {
    expect(codes(app("import './styles.css';"))).toEqual(['E_CODE_IMPORT']);
    expect(codes(app("import 'tailwindcss';"))).toEqual(['E_CODE_IMPORT']);
  });

  it('refuses re-exports from other modules', () => {
    expect(codes(`export * from 'lodash';\n${app('')}`)).toEqual(['E_CODE_IMPORT']);
    expect(codes(`export { x } from '../other';\n${app('')}`)).toEqual(['E_CODE_IMPORT']);
  });

  it('still refuses dynamic imports and require', () => {
    expect(codes(app('', "import('x'); return <div />;"))).toContain('E_CODE_IMPORT');
    expect(codes(app('', "require('fs'); return <div />;"))).toContain('E_CODE_IMPORT');
  });

  it('does not mistake text that mentions "from" for an import', () => {
    const source = app(
      '',
      "const note = \"Copied from 'somewhere' and imported from 'there'\"; return <p>{note}</p>;",
    );

    expect(issues(source)).toEqual([]);
  });
});

describe('names a tool may import', () => {
  it('names the component when a name does not exist, with what is available', () => {
    const [issue] = issues(app("import { Buton } from '@/components/ui/button';"));

    expect(issue?.code).toBe('E_CODE_UI_EXPORT');
    expect(issue?.message).toContain('"Buton" is not exported by \'@/components/ui/button\'');
    expect(issue?.message).toContain('Button, buttonVariants');
  });

  it('suggests similar icons when one is misspelt or renamed', () => {
    const [issue] = issues(app("import { Trash } from 'lucide-react';"));

    expect(issue?.code).toBe('E_CODE_UI_EXPORT');
    expect(issue?.message).toContain('"Trash" is not an available icon');
    expect(issue?.message).toContain('Trash2');
  });

  it('reports each wrong name once, even when it is imported twice', () => {
    const source = app(
      "import { Nope } from 'lucide-react';\nimport { Nope as Again } from 'lucide-react';",
    );

    expect(issues(source)).toHaveLength(1);
  });

  it('wants named imports from the UI kit, not a default or namespace import', () => {
    expect(codes(app("import Button from '@/components/ui/button';"))).toEqual([
      'E_CODE_UI_EXPORT',
    ]);
    expect(codes(app("import * as UI from '@/components/ui/card';"))).toEqual(['E_CODE_UI_EXPORT']);
  });

  it('only offers cn from the helper module', () => {
    expect(codes(app("import { twMerge } from '@/lib/utils';"))).toEqual(['E_CODE_UI_EXPORT']);
  });
});

describe('data-palette', () => {
  const source = (attribute: string) =>
    `export default function App() { return <div ${attribute}>hi</div>; }`;

  it('reads two colours, primary first, or one used for both', () => {
    expect(paletteOf(source('data-palette="amber emerald"'))).toEqual({
      primary: 'amber',
      secondary: 'emerald',
    });
    expect(paletteOf(source("data-palette='blue'"))).toEqual({
      primary: 'blue',
      secondary: 'blue',
    });
    expect(paletteOf(source('className="x"'))).toBeNull();
  });

  it('accepts a valid palette in the scan', () => {
    expect(scanCode(source('data-palette="amber emerald"'), null)).toEqual([]);
  });

  it('refuses a colour Tailwind does not have, and lists what does exist', () => {
    const [issue] = scanCode(source('data-palette="golden green"'), null);

    expect(issue?.code).toBe('E_CODE_PALETTE');
    expect(issue?.message).toContain('data-palette="golden green"');
    expect(issue?.message).toContain('amber, emerald'.split(', ')[0]);
    expect(issue?.message).toContain('emerald');
  });

  it('refuses three colours or none', () => {
    expect(scanCode(source('data-palette="amber emerald blue"'), null)[0]?.code).toBe(
      'E_CODE_PALETTE',
    );
    expect(scanCode(source('data-palette=""'), null)[0]?.code).toBe('E_CODE_PALETTE');
  });

  it('writes the theme variables for light and dark, on the element and on the page root', () => {
    const css = paletteCss({ primary: 'amber', secondary: 'emerald' });

    expect(css).toContain(':root,[data-palette="amber emerald"]{');
    expect(css).toContain(':root.dark,.dark [data-palette="amber emerald"]{');
    // The page is the primary's lightest tint in light mode and the secondary's darkest shade in dark mode.
    expect(css).toContain('--background:var(--color-amber-50)');
    expect(css).toContain('--background:var(--color-emerald-950)');
    expect(css).toContain('--primary:var(--color-amber-600)');
    expect(css).toContain('--primary:var(--color-amber-500)');
  });

  it('sets every variable the kit components read, for both modes', () => {
    const css = paletteCss({ primary: 'blue', secondary: 'orange' });
    const names = [
      'background',
      'foreground',
      'card',
      'card-foreground',
      'popover',
      'popover-foreground',
      'primary',
      'primary-foreground',
      'secondary',
      'secondary-foreground',
      'accent',
      'accent-foreground',
      'muted',
      'muted-foreground',
      'border',
      'input',
      'ring',
    ];

    for (const name of names) {
      expect(css.match(new RegExp(`--${name}:`, 'g'))?.length, name).toBe(2);
    }
  });

  it('also matches a single-colour attribute written with one name', () => {
    expect(paletteCss({ primary: 'teal', secondary: 'teal' })).toContain('[data-palette="teal"]');
  });

  it('lists the colour names for the builder', () => {
    expect(paletteGuide()).toContain('amber');
    expect(paletteGuide().split(', ')).toHaveLength(PALETTE_COLOURS.length);
  });
});

describe('surface colours used as text', () => {
  const tool = (className: string) =>
    `export default function App() { return <p className="${className}">hi</p>; }`;

  it.each(['text-secondary', 'text-accent', 'text-muted', 'text-card', 'text-background'])(
    'refuses %s, which is the colour of a panel and cannot be read on it',
    (cls) => {
      const [issue] = scanCode(tool(`font-bold ${cls}`), null);

      expect(issue?.code).toBe('E_CODE_TEXT_COLOUR');
      expect(issue?.message).toContain(`${cls} is a background colour`);
      expect(issue?.message).toContain('text-foreground');
    },
  );

  it('sees it behind a variant or inside a longer class list', () => {
    expect(scanCode(tool('dark:text-secondary'), null)[0]?.code).toBe('E_CODE_TEXT_COLOUR');
    expect(scanCode(tool('hover:text-accent p-4'), null)[0]?.code).toBe('E_CODE_TEXT_COLOUR');
  });

  it.each([
    'text-foreground',
    'text-muted-foreground',
    'text-primary',
    'text-primary-foreground',
    'text-secondary-foreground',
    'text-accent-foreground',
    'text-card-foreground',
    'text-destructive',
    'text-sm',
    'text-2xl',
    'text-center',
    'bg-secondary',
    'border-border',
    'bg-secondary/10 border-secondary',
  ])('allows %s', (cls) => {
    expect(scanCode(tool(cls), null)).toEqual([]);
  });

  it('tells the builder which text class to use on a secondary panel', () => {
    const [issue] = scanCode(tool('text-secondary'), null);

    expect(issue?.message).toContain('text-secondary-foreground (only on a bg-secondary panel)');
  });
});

describe('the UI kit list', () => {
  it('has no repeated names, and never offers an icon that shadows a JavaScript built-in', () => {
    expect(new Set(UI_ICONS).size).toBe(UI_ICONS.length);
    for (const names of Object.values(UI_COMPONENTS)) {
      expect(new Set(names).size).toBe(names.length);
    }
    expect(UI_ICONS).not.toContain('Map');
    expect(UI_ICONS).not.toContain('Set');
  });

  it('resolves only what is on it', () => {
    expect(resolveUiImport('react')).toEqual({ kind: 'react' });
    expect(resolveUiImport('@/components/ui/button')).toMatchObject({
      kind: 'component',
      module: 'button',
    });
    expect(resolveUiImport('@/lib/utils')).toMatchObject({ kind: 'utils' });
    expect(resolveUiImport('lucide-react')).toMatchObject({ kind: 'icons' });
    expect(resolveUiImport('@/components/ui/constructor')).toBeNull();
    expect(resolveUiImport('@/components/ui/../button')).toBeNull();
    expect(resolveUiImport('react-dom')).toBeNull();
  });

  it('writes every module and the helper into the instructions for the builder', () => {
    const guide = uiKitGuide();

    for (const module of Object.keys(UI_COMPONENTS)) {
      expect(guide).toContain(`'@/components/ui/${module}'`);
    }
    expect(guide).toContain("import { cn } from '@/lib/utils'");
    expect(guide).toContain('Trash2');
  });
});
