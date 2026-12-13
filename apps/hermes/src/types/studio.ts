import type { CodeManifest, ToolSpec } from '@studio/daedalus';

export type Device = 'desktop' | 'tablet' | 'mobile';

export type StudioView = 'chat' | 'preview';

export type FlowStage = 'planning' | 'asking' | 'review' | 'building';

export type Question = {
  id: string;
  question: string;
  options: string[];
};

export type Answer = {
  question: string;
  answer: string;
};

export type Plan = {
  title: string;
  summary: string;
  features: string[];
  fields: string[];
  layout: string;
  /** Plain-text wireframe and flow line from the planner; empty when there is none. */
  sketch?: string;
  /** Mermaid flowchart source of the tool's flow, already checked by the server; empty when there is none. */
  diagram?: string;
  assumptions: string[];
  outOfScope: string[];
};

export type Tier = 'SPEC' | 'CODE';

/** Which framework runs the planner and builder. */
export type Engine = 'langgraph' | 'adk';

/** The visual styles for custom tools. The API knows the same names. */
export type StyleName = 'Modern' | 'Minimal' | 'Creative' | 'Professional' | 'Friendly';

/** What one planner or builder run cost, as the server measured it. */
export type RunMetrics = {
  engine: Engine;
  durationMs: number;
  llmCalls: number;
  inputTokens: number;
  outputTokens: number;
  repairs: number;
};

type VersionBase = {
  number: number;
  prompt: string;
  plan: Plan;
  createdAt: string;
  /** Present on versions built in this session; restores run no agent, so they have none. */
  metrics?: RunMetrics;
};

export type Version =
  | (VersionBase & { kind: 'SPEC'; spec: ToolSpec })
  | (VersionBase & { kind: 'CODE'; compiled: string; manifest: CodeManifest });
/** How a comparison of the two engines is shown: one engine's result, or both next to each other. */
export type CompareView = Engine | 'both';

/** Two engines built the same request. `versions` maps each engine to the version it produced. */
export type Comparison = {
  versions: Partial<Record<Engine, number>>;
  /** An engine that could not build it, with the reason to show. */
  failed: Partial<Record<Engine, string>>;
  view: CompareView;
};

export type Flow = {
  prompt: string;
  /** Build with both engines and compare, instead of building with the selected one. */
  compare?: boolean;
  stage: FlowStage;
  answers: Answer[];
  questions: Question[];
  plan?: Plan;
  /** What the planner decided to build: a form-and-result tool or custom code. */
  tier?: Tier;
  /** What the planning step cost. */
  planMetrics?: RunMetrics;
  seconds: number;
};

export type StudioState = {
  toolId: string | null;
  error: string | null;
  /** A plain answer to a message that was not a tool request (a greeting or a question). */
  reply: string | null;
  versions: Version[];
  current: number | null;
  flow: Flow | null;
  device: Device;
  view: StudioView;
  reviewPlan: boolean;
  engine: Engine;
  /** The style the user chose once. With one, the planner never asks again. */
  style: StyleName | null;
  /** Set while the preview shows the two engines' results of one request. */
  compare: Comparison | null;
};

export type StudioAction =
  | { type: 'submit'; prompt: string; compare?: boolean }
  | { type: 'tick' }
  | { type: 'asked'; questions: Question[] }
  | { type: 'answered'; answers: Answer[] }
  | { type: 'planned'; plan: Plan; tier: Tier; metrics?: RunMetrics }
  | { type: 'approved' }
  | { type: 'built'; version: Version; toolId: string }
  | {
      type: 'compared';
      toolId: string;
      /** The versions the engines produced, in the order they were saved. */
      versions: Version[];
      failed: Partial<Record<Engine, string>>;
    }
  | { type: 'compareView'; view: CompareView }
  | { type: 'closeCompare' }
  | { type: 'failed'; message: string }
  | { type: 'dismissError' }
  | { type: 'replied'; message: string }
  | { type: 'cancel' }
  | { type: 'preview'; number: number }
  | { type: 'reset' }
  | { type: 'device'; device: Device }
  | { type: 'view'; view: StudioView }
  | { type: 'reviewPlan'; value: boolean }
  | { type: 'engine'; engine: Engine }
  | { type: 'style'; style: StyleName | null };
