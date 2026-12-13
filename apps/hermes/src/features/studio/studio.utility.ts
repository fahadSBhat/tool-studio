import type { CodeManifest, ToolSpec } from '@studio/daedalus';

import type { CompareResponse, ToolWithVersion } from '@/schemas/tool';
import type { Answer, Engine, Plan, RunMetrics, StyleName, Version } from '@/types/studio';

import { STYLE_NAMES, STYLE_STORAGE_KEY } from './studio.constants';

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

const manifestPlan = (manifest: CodeManifest): Plan => ({
  title: manifest.title,
  summary: manifest.tagline ?? manifest.title,
  features: manifest.storage ? [manifest.storage.label] : [],
  fields: manifest.storage?.fields.map((field) => field.label) ?? [],
  layout: 'Custom interface in a sandbox',
  assumptions: [],
  outOfScope: [],
});

export const versionFromApi = ({ version, metrics }: ToolWithVersion): Version => {
  const prompt =
    version.restoredFrom === null ? version.prompt : `Restored v${version.restoredFrom}`;
  if (version.kind === 'CODE') {
    return {
      kind: 'CODE',
      number: version.number,
      prompt,
      plan: manifestPlan(version.manifest),
      compiled: version.compiled,
      manifest: version.manifest,
      createdAt: version.createdAt,
      metrics,
    };
  }
  return {
    kind: 'SPEC',
    number: version.number,
    prompt,
    plan: planFromSpec(version.spec),
    spec: version.spec,
    createdAt: version.createdAt,
    metrics,
  };
};

/**
 * Turns a comparison answer into what the studio keeps: the versions each engine saved, in the order
 * they were saved, and the reason for any engine that could not build it.
 */
export const comparisonFromApi = ({
  tool,
  results,
}: CompareResponse): { versions: Version[]; failed: Partial<Record<Engine, string>> } => {
  const versions: Version[] = [];
  const failed: Partial<Record<Engine, string>> = {};
  for (const result of results) {
    if (result.version) {
      versions.push(
        versionFromApi({
          tool,
          version: result.version,
          // A saved version always knows which engine built it, even if the cost was not sent.
          metrics: result.metrics ?? undefined,
        }),
      );
    } else {
      failed[result.engine] = result.error ?? 'It could not be built.';
    }
  }
  return { versions, failed };
};

const isStyleName = (value: unknown): value is StyleName =>
  typeof value === 'string' && (STYLE_NAMES as readonly string[]).includes(value);

/** The style remembered in this browser, or null. Storage can be blocked, so this never throws. */
export const readStoredStyle = (): StyleName | null => {
  try {
    const value = window.localStorage.getItem(STYLE_STORAGE_KEY);
    return isStyleName(value) ? value : null;
  } catch {
    return null;
  }
};

export const writeStoredStyle = (style: StyleName | null) => {
  try {
    if (style) window.localStorage.setItem(STYLE_STORAGE_KEY, style);
    else window.localStorage.removeItem(STYLE_STORAGE_KEY);
  } catch {
    // The choice then lasts only until the page is closed, which is fine.
  }
};

/**
 * The style the user picked when the planner asked, found in their answers: the option text starts with
 * the style's name ("Modern — clean and calm, ..."). Null when none of the answers is a style.
 */
export const styleFromAnswers = (answers: Answer[]): StyleName | null => {
  for (const entry of answers) {
    if (!/style|look|feel/i.test(entry.question)) continue;
    const text = entry.answer.trim().toLowerCase();
    const found = STYLE_NAMES.find((name) => text.startsWith(name.toLowerCase()));
    if (found) return found;
  }
  return null;
};

export const ENGINE_LABELS: Record<Engine, string> = {
  langgraph: 'LangGraph',
  adk: 'Google ADK',
};

const compactCount = (value: number) =>
  value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);

/** One line that lets two runs be compared: engine, time, model calls, tokens, repairs. */
export const formatMetrics = (metrics: RunMetrics): string => {
  const tokens = metrics.inputTokens + metrics.outputTokens;
  return [
    ENGINE_LABELS[metrics.engine],
    `${(metrics.durationMs / 1000).toFixed(1)}s`,
    `${metrics.llmCalls} model ${metrics.llmCalls === 1 ? 'call' : 'calls'}`,
    tokens > 0 ? `${compactCount(tokens)} tokens` : null,
    metrics.repairs > 0
      ? `${metrics.repairs} ${metrics.repairs === 1 ? 'repair' : 'repairs'}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
};
