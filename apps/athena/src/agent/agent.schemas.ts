import type { CodeManifest, ToolSpec } from '@studio/daedalus';
import { z } from 'zod';
import { MAX_ANSWER_LENGTH, MAX_ANSWERS, MAX_QUESTIONS } from './agent.constants';

export const answerSchema = z.strictObject({
  question: z.string().trim().min(1).max(300),
  answer: z.string().trim().min(1).max(MAX_ANSWER_LENGTH),
});
export type Answer = z.output<typeof answerSchema>;
export const answersSchema = z.array(answerSchema).max(MAX_ANSWERS).default([]);

export const questionSchema = z.object({
  id: z.string().min(1).max(40),
  question: z.string().min(1).max(200),
  options: z.array(z.string().min(1).max(120)).max(6).default([]),
});
export type Question = z.output<typeof questionSchema>;

/** What the intake step returns. `fit` is decided by the model but checked against the capability list. */
export const intakeSchema = z.object({
  understood: z.string().max(400),
  fit: z.enum(['spec', 'code', 'unsupported', 'chat']),
  // For "unsupported" a short explanation; for "chat" the whole answer to the user.
  reason: z.string().max(1200).default(''),
  // Only for a change to an existing tool: "rewrite" when the request is really a different tool or a redesign.
  scope: z.enum(['small', 'rewrite']).default('small'),
  questions: z.array(questionSchema).max(MAX_QUESTIONS).default([]),
});
export type Intake = z.output<typeof intakeSchema>;

const DIAGRAM_START = /^(flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/;
// Directives, click handlers, HTML, scripts and links have no place in a plan diagram.
const DIAGRAM_FORBIDDEN =
  /%%|<|javascript:|https?:|^\s*(click|call|style|classDef|class|linkStyle|href|callback)\b/im;
const MAX_DIAGRAM_LINES = 24;

/** Keeps a model-written Mermaid flowchart only when it is plain; otherwise returns an empty string. */
export const cleanDiagram = (source: string): string => {
  const text = source
    .replace(/^```(?:mermaid)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const lines = text.split('\n');
  if (!text || lines.length > MAX_DIAGRAM_LINES) return '';
  if (!DIAGRAM_START.test(lines[0]!.trim())) return '';
  if (DIAGRAM_FORBIDDEN.test(text)) return '';
  return text;
};

/** Shown on the plan card. Mirrors the web app's `Plan` type. */
export const planSchema = z.object({
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(400),
  features: z.array(z.string().max(120)).max(8).default([]),
  fields: z.array(z.string().max(80)).max(20).default([]),
  layout: z.string().max(240).default('Form with a result panel'),
  // A small plain-text wireframe of the screen, plus a one-line flow. Shown in a monospace block.
  sketch: z.string().max(1200).default(''),
  // Mermaid flowchart source for the flow of the tool. Anything unsafe or not a flowchart becomes empty.
  diagram: z.string().max(1500).default('').transform(cleanDiagram),
  assumptions: z.array(z.string().max(200)).max(6).default([]),
  outOfScope: z.array(z.string().max(200)).max(6).default([]),
});
export type Plan = z.output<typeof planSchema>;

/** SPEC is a form-and-result tool the engine draws. CODE is a custom React component run in a sandbox. */
export const tierSchema = z.enum(['SPEC', 'CODE']);
export type Tier = z.output<typeof tierSchema>;

export type PlanOutcome =
  | { status: 'questions'; questions: Question[] }
  | { status: 'plan'; tier: Tier; plan: Plan }
  | { status: 'unsupported'; message: string }
  | { status: 'reply'; message: string };

/** The tool being changed, when the user is refining rather than creating. */
export type Base =
  { tier: 'SPEC'; spec: ToolSpec } | { tier: 'CODE'; source: string; manifest: CodeManifest };
