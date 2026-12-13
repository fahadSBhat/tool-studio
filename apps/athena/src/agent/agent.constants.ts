/** Settings key in `infra_settings`: `{ "fast": "<model id>", "strong": "<model id>" }`. */
export const AI_MODELS_SETTING_KEY = 'ai.models';

/** Injection token for replacing the model in tests. */
export const AGENT_CALLER = Symbol('AGENT_CALLER');

/** Injection token for replacing the ADK models in tests. */
export const ADK_MODEL_FACTORY = Symbol('ADK_MODEL_FACTORY');

/** Settings key in infra_settings: `false` switches the Google ADK engine off. Missing means on. */
export const ADK_ENGINE_SETTING_KEY = 'ai.adkEnabled';

/** Settings key in infra_settings: `false` switches custom code tools off. Missing means on. */
export const CODE_TIER_SETTING_KEY = 'tools.codeTierEnabled';

/**
 * Code builds use the fast model. Measured on the same to-do request: the strong model took 34 to 158
 * seconds (its hidden reasoning used the output allowance and replies were cut off); the fast model
 * took under 6 seconds and finished cleanly.
 */
export const CODE_MODEL_TIER = 'fast' as const;

export const MAX_REPAIRS = 2;

/** Used by the evals: how long to wait before retrying a model call that hit a rate limit or a busy error. */
export const AGENT_CALLER_RETRY = { delaysMs: [3_000, 8_000, 20_000] } as const;
export const MAX_QUESTIONS = 3;
export const MAX_ANSWERS = 6;
export const MODEL_TIMEOUT_MS = 60_000;
export const MAX_ANSWER_LENGTH = 300;

export const MODEL_TIERS = ['fast', 'strong'] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];
