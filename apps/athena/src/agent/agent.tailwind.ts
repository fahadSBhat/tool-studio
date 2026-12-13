import { readFileSync } from 'node:fs';
import { paletteCss, paletteOf } from '@studio/daedalus';
import type { Palette } from '@studio/daedalus';
import { compile, optimize } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { irisStylesDir, uiComponentFiles } from './agent.ui-kit';

/**
 * Styles for custom tools. The browser sandbox has no network, so Tailwind runs here and its output travels
 * with the code. There are two sheets:
 *
 * - the **kit sheet**, the same for every tool: the base styles, the theme and every class the UI kit's
 *   components use. It goes into the runtime, which the sandbox loads once.
 * - a **tool sheet**, per tool: only the classes the tool's own source adds.
 *
 * Both use the theme the app uses, read from the UI kit's own sheet so they cannot drift: colour classes
 * like `bg-primary` are defined there as references to theme variables, which the page fills in for light
 * or dark mode.
 */
const themeBlock = (): string => {
  const theme = /@theme inline \{[\s\S]*?\n\}/.exec(
    readFileSync(`${irisStylesDir()}/global.css`, 'utf8'),
  )?.[0];
  if (!theme) throw new Error('The UI kit theme could not be read');
  return theme;
};

const SHARED = (theme: string) =>
  [
    "@import 'tw-animate-css';",
    '@custom-variant dark (&:is(.dark *));',
    theme,
    '@layer base { * { @apply border-border outline-ring/50; } }',
  ].join('\n');

/** Everything: base styles, theme and utilities. */
const kitInput = () => `@import 'tailwindcss';\n${SHARED(themeBlock())}`;

/**
 * Theme and utilities only. The base styles are already on the page from the kit sheet. When the tool names
 * a palette (`data-palette="amber emerald"`), the rules that re-theme the page for it come last. They refer
 * to Tailwind's colour variables, which Tailwind then includes in this sheet because something uses them.
 */
const toolInput = (palette: Palette | null) =>
  [
    "@import 'tailwindcss/theme.css' layer(theme);",
    "@import 'tailwindcss/utilities.css' layer(utilities);",
    SHARED(themeBlock()),
    ...(palette ? [paletteCss(palette)] : []),
  ].join('\n');

const scan = (content: string) => new Scanner({}).scanFiles([{ content, extension: 'tsx' }]);

const render = async (input: string, candidates: Iterable<string>): Promise<string> => {
  const compiler = await compile(input, { base: irisStylesDir(), onDependency: () => {} });
  return optimize(compiler.build([...new Set(candidates)]), { minify: true }).code;
};

let kit: { candidates: Set<string>; css: Promise<string> } | undefined;

const loadKit = () => {
  if (!kit) {
    const candidates = new Set(
      uiComponentFiles().flatMap((file) => scan(readFileSync(file, 'utf8'))),
    );
    kit = { candidates, css: render(kitInput(), candidates) };
  }
  return kit;
};

/** The sheet every tool shares. Built once per process. */
export const kitCss = (): Promise<string> => loadKit().css;

/**
 * The classes this tool's own source uses that the kit sheet does not already carry. Only complete class
 * names are found, which is why the builder is told never to assemble them from pieces.
 */
export async function toolCss(source: string): Promise<string> {
  const { candidates } = loadKit();
  return render(
    toolInput(paletteOf(source)),
    scan(source).filter((candidate) => !candidates.has(candidate)),
  );
}
