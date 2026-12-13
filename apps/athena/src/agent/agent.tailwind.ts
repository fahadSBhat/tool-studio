import { readFileSync } from 'node:fs';
import { paletteCss, paletteOf } from '@studio/daedalus';
import type { Palette } from '@studio/daedalus';
import { compile, optimize } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { irisStylesDir, uiComponentFiles } from './agent.ui-kit';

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

const kitInput = () => `@import 'tailwindcss';\n${SHARED(themeBlock())}`;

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

export const kitCss = (): Promise<string> => loadKit().css;

export async function toolCss(source: string): Promise<string> {
  const { candidates } = loadKit();
  return render(
    toolInput(paletteOf(source)),
    scan(source).filter((candidate) => !candidates.has(candidate)),
  );
}
