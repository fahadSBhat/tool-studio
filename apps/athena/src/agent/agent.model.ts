import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { AgentJsonError } from './agent.graph';
import type { JsonCaller } from './agent.graph';
import { MODEL_TIMEOUT_MS } from './agent.constants';
import type { ModelTier } from './agent.constants';

const TEMPERATURE: Record<ModelTier, number> = { fast: 0.3, strong: 0.2 };
const MAX_OUTPUT_TOKENS = 16_384;

const FENCE = /^```(?:json)?\s*([\s\S]*?)\s*```$/i;

/** Pulls the JSON object out of a model reply, tolerating a code fence around it. */
export const parseJsonReply = (text: string): unknown => {
  const trimmed = text.trim();
  const body = FENCE.exec(trimmed)?.[1] ?? trimmed;
  if (!body) throw new AgentJsonError('The model returned an empty reply');
  try {
    const value: unknown = JSON.parse(body);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new AgentJsonError('The model reply was not a JSON object');
    }
    return value;
  } catch (error) {
    if (error instanceof AgentJsonError) throw error;
    throw new AgentJsonError('The model reply was not valid JSON');
  }
};

const textOf = (content: unknown): string => {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part: unknown) =>
      typeof part === 'object' && part !== null && 'text' in part && typeof part.text === 'string'
        ? part.text
        : '',
    )
    .join('');
};

export type ModelIds = Record<ModelTier, string>;

/** Real Gemini calls. The model ids come from the caller (infra settings), never from this file. */
export type UsageListener = (usage: { input: number; output: number }) => void;

export const createGeminiCaller = (
  apiKey: string,
  models: ModelIds,
  /** Called after every model call with its token counts, so a run can report what it cost. */
  onUsage?: UsageListener,
): JsonCaller => {
  const cache = new Map<ModelTier, ChatGoogleGenerativeAI>();
  const modelFor = (tier: ModelTier) => {
    let model = cache.get(tier);
    if (!model) {
      model = new ChatGoogleGenerativeAI({
        apiKey,
        model: models[tier],
        temperature: TEMPERATURE[tier],
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        maxRetries: 1,
        json: true,
      });
      cache.set(tier, model);
    }
    return model;
  };

  return async ({ tier, system, user }) => {
    const reply = await modelFor(tier).invoke([new SystemMessage(system), new HumanMessage(user)], {
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
    onUsage?.({
      input: reply.usage_metadata?.input_tokens ?? 0,
      output: reply.usage_metadata?.output_tokens ?? 0,
    });
    const finish = reply.response_metadata?.finishReason as string | undefined;
    if (finish === 'MAX_TOKENS') throw new AgentJsonError('The model reply was cut off');
    return parseJsonReply(textOf(reply.content));
  };
};
