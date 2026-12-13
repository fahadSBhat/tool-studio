import type { ToolSpec } from '@studio/daedalus';

import type { ToolWithVersion } from '@/schemas/tool';
import type { Plan, Version } from '@/types/studio';

/** The plan card is a readable summary of the real spec the server saved. */
export const planFromSpec = (spec: ToolSpec): Plan => ({
  title: spec.title,
  summary: spec.tagline ?? spec.title,
  features: spec.display.map((entry) => entry.label),
  fields: spec.fields.map((field) => field.label),
  layout: 'Form with a result panel',
  assumptions: [],
  outOfScope: [],
});

export const errorText = (error: unknown) =>
  error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.';

export const versionFromApi = ({ version }: ToolWithVersion): Version => ({
  number: version.number,
  prompt: version.restoredFrom === null ? version.prompt : `Restored v${version.restoredFrom}`,
  plan: planFromSpec(version.spec),
  spec: version.spec,
  createdAt: version.createdAt,
});
