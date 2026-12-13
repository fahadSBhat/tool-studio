const SEPARATOR = ' — ';

/** Splits an answer option like "Modern — clean and calm" into its name and description. */
export const splitOption = (option: string): [name: string, description: string | null] => {
  const at = option.indexOf(SEPARATOR);
  if (at <= 0) return [option, null];
  return [option.slice(0, at), option.slice(at + SEPARATOR.length)];
};
