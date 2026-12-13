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

type VersionBase = {
  number: number;
  prompt: string;
  plan: Plan;
  createdAt: string;
};

export type Version =
  | (VersionBase & { kind: 'SPEC'; spec: ToolSpec })
  | (VersionBase & { kind: 'CODE'; compiled: string; manifest: CodeManifest });
export type Flow = {
  prompt: string;
  stage: FlowStage;
  answers: Answer[];
  questions: Question[];
  plan?: Plan;
  /** What the planner decided to build: a form-and-result tool or custom code. */
  tier?: Tier;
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
};

export type StudioAction =
  | { type: 'submit'; prompt: string }
  | { type: 'tick' }
  | { type: 'asked'; questions: Question[] }
  | { type: 'answered'; answers: Answer[] }
  | { type: 'planned'; plan: Plan; tier: Tier }
  | { type: 'approved' }
  | { type: 'built'; version: Version; toolId: string }
  | { type: 'failed'; message: string }
  | { type: 'dismissError' }
  | { type: 'replied'; message: string }
  | { type: 'cancel' }
  | { type: 'preview'; number: number }
  | { type: 'reset' }
  | { type: 'device'; device: Device }
  | { type: 'view'; view: StudioView }
  | { type: 'reviewPlan'; value: boolean };
