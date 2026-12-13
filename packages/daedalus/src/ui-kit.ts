/**
 * What a custom tool may import besides React: a small, fixed part of the app's own UI kit (shadcn
 * components), a class helper, and some icons. The safety scan, the compiler, the sandbox runtime and the
 * builder's prompt all read this one list, so they cannot disagree about what is available.
 *
 * Generated code imports these like any shadcn project does, for example
 * `import { Button } from '@/components/ui/button'`. Nothing else can be imported.
 */

/** Component modules, by file name, with the names each one may import. */
export const UI_COMPONENTS = {
  button: ['Button', 'buttonVariants'],
  input: ['Input'],
  textarea: ['Textarea'],
  label: ['Label'],
  card: [
    'Card',
    'CardHeader',
    'CardFooter',
    'CardTitle',
    'CardAction',
    'CardDescription',
    'CardContent',
  ],
  badge: ['Badge', 'badgeVariants'],
  checkbox: ['Checkbox'],
  switch: ['Switch'],
  select: [
    'Select',
    'SelectContent',
    'SelectGroup',
    'SelectItem',
    'SelectLabel',
    'SelectSeparator',
    'SelectTrigger',
    'SelectValue',
  ],
  tabs: ['Tabs', 'TabsList', 'TabsTrigger', 'TabsContent'],
  dialog: [
    'Dialog',
    'DialogClose',
    'DialogContent',
    'DialogDescription',
    'DialogFooter',
    'DialogHeader',
    'DialogTitle',
    'DialogTrigger',
  ],
  progress: ['Progress'],
  slider: ['Slider'],
  table: [
    'Table',
    'TableHeader',
    'TableBody',
    'TableFooter',
    'TableHead',
    'TableRow',
    'TableCell',
    'TableCaption',
  ],
  alert: ['Alert', 'AlertTitle', 'AlertDescription'],
  'radio-group': ['RadioGroup', 'RadioGroupItem'],
  skeleton: ['Skeleton'],
} as const satisfies Record<string, readonly string[]>;

export type UiComponentModule = keyof typeof UI_COMPONENTS;

/** The helper that joins class names, imported as `import { cn } from '@/lib/utils'`. */
export const UI_UTILS = ['cn'] as const;

/** Icons from lucide-react. A fixed list keeps the runtime small; importing any other name is refused. */
export const UI_ICONS = [
  'Plus',
  'Minus',
  'X',
  'Check',
  'Trash2',
  'Pencil',
  'Search',
  'Settings',
  'House',
  'Calendar',
  'CalendarDays',
  'Clock',
  'Timer',
  'Play',
  'Pause',
  'Square',
  'RotateCcw',
  'RefreshCw',
  'Star',
  'Heart',
  'Bookmark',
  'Tag',
  'Filter',
  'ChevronDown',
  'ChevronUp',
  'ChevronLeft',
  'ChevronRight',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Menu',
  'Ellipsis',
  'Info',
  'TriangleAlert',
  'CircleCheck',
  'CircleX',
  'CircleAlert',
  'Eye',
  'EyeOff',
  'Download',
  'Upload',
  'Copy',
  'Save',
  'Share2',
  'Link',
  'Mail',
  'Phone',
  'User',
  'Users',
  'Lock',
  'LockOpen',
  'Sun',
  'Moon',
  'Image',
  'FileText',
  'Folder',
  'List',
  'LayoutGrid',
  'ChartColumn',
  'ChartLine',
  'TrendingUp',
  'TrendingDown',
  'DollarSign',
  'Calculator',
  'Target',
  'Flag',
  'Bell',
  'Zap',
  'Sparkles',
  'Trophy',
  'Smile',
  'ThumbsUp',
  'Flame',
  'Dumbbell',
  'Utensils',
  'Coffee',
  'Book',
  'BookOpen',
  'Music',
  'Camera',
  'MapPin',
  'Wallet',
  'ShoppingCart',
  'Gift',
  'Lightbulb',
  'Hourglass',
  'Repeat',
  'Shuffle',
  'Undo2',
  'Redo2',
  'ListChecks',
  'ListTodo',
  'Hash',
  'Percent',
  'Ruler',
  'Scale',
  'Weight',
  'Activity',
  'HeartPulse',
  'Droplet',
  'Leaf',
] as const;

/**
 * A tool takes its colours from two of Tailwind's colour families. It names them once, on its outermost
 * element: `data-palette="amber emerald"`. The compiler then re-themes the whole page for them (see
 * `paletteCss`), so every UI kit component and every theme class (`bg-primary`, `bg-card`, ...) follows.
 */
export const PALETTE_COLOURS = [
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
] as const;

export type PaletteColour = (typeof PALETTE_COLOURS)[number];

export const isPaletteColour = (value: string): value is PaletteColour =>
  (PALETTE_COLOURS as readonly string[]).includes(value);

/** Finds `data-palette="a b"` in a tool's source. */
export const PALETTE_ATTRIBUTE = /\bdata-palette\s*=\s*["']([^"']*)["']/;

export type Palette = { primary: PaletteColour; secondary: PaletteColour };

/** The palette a tool's source asks for, or null when it names none or names a colour that does not exist. */
export const paletteOf = (source: string): Palette | null => {
  const [primary = '', secondary = primary, ...rest] =
    PALETTE_ATTRIBUTE.exec(source)?.[1]?.trim().split(/\s+/) ?? [];
  if (!primary || rest.length) return null;
  return isPaletteColour(primary) && isPaletteColour(secondary) ? { primary, secondary } : null;
};

/**
 * The theme variables for a palette, for light and for dark mode. Shades are fixed so text stays readable:
 * the page is the primary colour's lightest tint (or the secondary's darkest shade in dark mode), cards are a
 * step away from it, and buttons take the primary colour with a contrasting label.
 */
const shades = (p: string, s: string) => {
  const c = (name: string, shade: number) => `var(--color-${name}-${shade})`;
  return {
    light: {
      background: c(p, 50),
      foreground: c(s, 950),
      card: c(s, 50),
      'card-foreground': c(s, 950),
      popover: c(s, 50),
      'popover-foreground': c(s, 950),
      primary: c(p, 600),
      'primary-foreground': c(p, 50),
      secondary: c(s, 100),
      'secondary-foreground': c(s, 900),
      accent: c(s, 100),
      'accent-foreground': c(s, 900),
      muted: c(s, 100),
      'muted-foreground': c(s, 700),
      border: c(p, 200),
      input: c(p, 200),
      ring: c(p, 500),
    },
    dark: {
      background: c(s, 950),
      foreground: c(p, 50),
      card: c(s, 900),
      'card-foreground': c(p, 50),
      popover: c(s, 900),
      'popover-foreground': c(p, 50),
      primary: c(p, 500),
      'primary-foreground': c(p, 950),
      secondary: c(s, 800),
      'secondary-foreground': c(s, 50),
      accent: c(s, 800),
      'accent-foreground': c(s, 50),
      muted: c(s, 800),
      'muted-foreground': c(s, 300),
      border: c(s, 700),
      input: c(s, 700),
      ring: c(p, 400),
    },
  };
};

const declarations = (values: Record<string, string>) =>
  Object.entries(values)
    .map(([name, value]) => `--${name}:${value}`)
    .join(';');

/**
 * CSS that re-themes the page for a palette. It is set on the element that carries `data-palette` and on the
 * page root, because menus and dialogs are drawn in a portal on the body, outside that element, and the
 * page behind a tool should match it.
 */
export const paletteCss = ({ primary, secondary }: Palette): string => {
  const { light, dark } = shades(primary, secondary);
  const writtenAs = [`${primary} ${secondary}`, ...(primary === secondary ? [primary] : [])];
  const targets = writtenAs.map((value) => `[data-palette="${value}"]`);
  return [
    `:root,${targets.join(',')}{${declarations(light)}}`,
    `:root.dark,${targets.map((target) => `.dark ${target}`).join(',')}{${declarations(dark)}}`,
  ].join('\n');
};

export const UI_IMPORT = {
  component: (module: string) => `@/components/ui/${module}`,
  utils: '@/lib/utils',
  icons: 'lucide-react',
  react: 'react',
} as const;

/** Where an import path leads, or null when a tool may not import it. */
export type UiImportTarget =
  | { kind: 'react' }
  | { kind: 'icons'; names: readonly string[] }
  | { kind: 'utils'; names: readonly string[] }
  | { kind: 'component'; module: UiComponentModule; names: readonly string[] };

export const resolveUiImport = (path: string): UiImportTarget | null => {
  if (path === UI_IMPORT.react) return { kind: 'react' };
  if (path === UI_IMPORT.icons) return { kind: 'icons', names: UI_ICONS };
  if (path === UI_IMPORT.utils) return { kind: 'utils', names: UI_UTILS };
  const match = /^@\/components\/ui\/([a-z-]+)$/.exec(path);
  const module = match?.[1];
  if (module && Object.hasOwn(UI_COMPONENTS, module)) {
    const key = module as UiComponentModule;
    return { kind: 'component', module: key, names: UI_COMPONENTS[key] };
  }
  return null;
};

/** The colour names a tool may use in `data-palette`, written out for the builder's prompt. */
export const paletteGuide = (): string => PALETTE_COLOURS.join(', ');

/** The imports a tool may use, written out for the builder's prompt. */
export const uiKitGuide = (): string =>
  [
    ...Object.entries(UI_COMPONENTS).map(
      ([module, names]) =>
        `  import { ${names.join(', ')} } from '${UI_IMPORT.component(module)}';`,
    ),
    `  import { cn } from '${UI_IMPORT.utils}';`,
    `  import { ${UI_ICONS.join(', ')} } from '${UI_IMPORT.icons}';  // use only the names you need`,
  ].join('\n');
