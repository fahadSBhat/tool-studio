import type { Answer } from './agent.schemas';

/**
 * Visual styles offered to the user when a tool has its own interface. The name and description are
 * shown as the answer options; the guidance is only given to the builder, never to the user.
 * Colours always come from the theme variables, so a style changes shape, spacing and mood, not brand colours.
 */
/** The names the API accepts as a remembered style. Kept equal to STYLE_PRESETS by a test. */
export const STYLE_NAMES = ['Modern', 'Minimal', 'Creative', 'Professional', 'Friendly'] as const;
export type StyleName = (typeof STYLE_NAMES)[number];

export interface StylePreset {
  name: string;
  description: string;
  guidance: string;
}

export const STYLE_PRESETS: readonly StylePreset[] = [
  {
    name: 'Modern',
    description: 'clean and calm, generous space, subtle details',
    guidance:
      'Modern and restrained: generous spacing, one clear focal point per screen, a strong type scale with weight contrast, thin borders instead of heavy shadows, small radii, short subtle transitions on hover and focus only.',
  },
  {
    name: 'Minimal',
    description: 'almost nothing but the content, very quiet',
    guidance:
      'Minimal: very few elements, no decoration, no shadows or gradients, hairline borders, left-aligned text, lots of empty space, one accent use of the primary colour for the main action.',
  },
  {
    name: 'Creative',
    description: 'bold and playful, big type, unexpected layout',
    guidance:
      'Creative: bold oversized headings, an asymmetric or overlapping layout, larger radii, playful but purposeful motion on entry, expressive spacing. Still readable and still keyboard friendly; no more than two typographic styles.',
  },
  {
    name: 'Professional',
    description: 'structured and trustworthy, dense but tidy',
    guidance:
      'Professional: a clear grid, compact consistent spacing, tidy tables and cards, muted palette with the primary colour used sparingly, small radii, no motion except state feedback.',
  },
  {
    name: 'Friendly',
    description: 'soft and rounded, warm and approachable',
    guidance:
      'Friendly: large rounded corners, soft borders, comfortable touch targets, short welcoming copy, gentle hover and press feedback, plenty of breathing room.',
  },
];

/** The exact option text for the style question: "Modern — clean and calm, ...". */
export const styleOptions = (): string[] =>
  STYLE_PRESETS.map((preset) => `${preset.name} — ${preset.description}`);

/** The preset the user picked, found by the name an answer starts with. */
export const pickedStyle = (answers: Answer[]): StylePreset | null => {
  for (const entry of answers) {
    const text = entry.answer.trim().toLowerCase();
    const found = STYLE_PRESETS.find((preset) => text.startsWith(preset.name.toLowerCase()));
    if (found) return found;
  }
  return null;
};

/** The preset with this name, or null. Used for the style the user chose earlier and the studio remembered. */
export const styleNamed = (name: string | null | undefined): StylePreset | null =>
  STYLE_PRESETS.find((preset) => preset.name === name) ?? null;
