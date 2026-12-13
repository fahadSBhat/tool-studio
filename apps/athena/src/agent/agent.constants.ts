/** Settings key in `infra_settings`: `{ "fast": "<model id>", "strong": "<model id>" }`. */
export const AI_MODELS_SETTING_KEY = 'ai.models';

/** Injection token for replacing the model in tests. */
export const AGENT_CALLER = Symbol('AGENT_CALLER');

export const MAX_REPAIRS = 2;
export const MAX_QUESTIONS = 3;
export const MAX_ANSWERS = 6;
export const MODEL_TIMEOUT_MS = 60_000;
export const MAX_ANSWER_LENGTH = 300;

export const MODEL_TIERS = ['fast', 'strong'] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];
