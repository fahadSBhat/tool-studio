/** Escapes `%`, `_` and `\` so user input is matched literally inside a LIKE / ILIKE pattern. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (char) => `\\${char}`);
}
