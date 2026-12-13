const SEPARATOR = ' — ';

/** The diagram as a Markdown code block, the form it can be pasted into docs and README files. */
export const diagramMarkdown = (source: string): string =>
  `\`\`\`mermaid\n${source.trim()}\n\`\`\``;

/** An SVG string as a data URL for an <img>, which never runs scripts. */
export const svgDataUrl = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Splits an answer option like "Modern — clean and calm" into its name and description. */
export const splitOption = (option: string): [name: string, description: string | null] => {
  const at = option.indexOf(SEPARATOR);
  if (at <= 0) return [option, null];
  return [option.slice(0, at), option.slice(at + SEPARATOR.length)];
};
