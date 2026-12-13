import { BRIDGE_LIMITS } from './tool-sandbox.constants';

export type BridgeApi = {
  save: (data: Record<string, unknown>) => Promise<unknown>;
  list: () => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
};

type Target = { postMessage: (message: unknown, targetOrigin: string) => void };

type Options = {
  /** The sandboxed frame's window. Read each time, because it changes when the frame reloads. */
  frameWindow: () => Target | null;
  api: BridgeApi;
  onFlood: () => void;
  now?: () => number;
};

const METHODS = new Set(['save', 'list', 'remove']);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const messageOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : 'Something went wrong';

/**
 * Host side of `toolStore`. A message is acted on only if it came from the tool's own frame, has the
 * exact expected shape, is small, and is within the call rate. Everything else is ignored or refused.
 */
export const createBridge = ({ frameWindow, api, onFlood, now = Date.now }: Options) => {
  const calls: number[] = [];
  let refused = 0;

  const reply = (id: string, body: { ok: true; result: unknown } | { ok: false; error: string }) =>
    frameWindow()?.postMessage({ __toolStore: 1, id, ...body }, '*');

  return async (event: Pick<MessageEvent, 'source' | 'origin' | 'data'>): Promise<void> => {
    const target = frameWindow();
    if (!target || event.source !== target) return;
    // A frame without same-origin has the opaque origin "null". Anything else is not our sandbox.
    if (event.origin !== 'null') return;

    const message: unknown = event.data;
    if (!isObject(message) || message.__toolStore !== 1) return;
    const { id, method, args } = message;
    if (typeof id !== 'string' || id.length === 0 || id.length > 40) return;

    const refuse = (error: string) => {
      refused += 1;
      reply(id, { ok: false, error });
      if (refused >= BRIDGE_LIMITS.maxRefused) onFlood();
    };

    const at = now();
    while (calls.length > 0 && at - (calls[0] ?? 0) > BRIDGE_LIMITS.windowMs) calls.shift();
    if (calls.length >= BRIDGE_LIMITS.maxCalls) return refuse('Too many requests. Slow down.');
    calls.push(at);

    if (typeof method !== 'string' || !METHODS.has(method) || !Array.isArray(args)) {
      return refuse('That request was not valid.');
    }
    let size: number;
    try {
      size = JSON.stringify(args).length;
    } catch {
      return refuse('That request was not valid.');
    }
    if (size > BRIDGE_LIMITS.maxBytes) return refuse('That is too much data to save at once.');

    try {
      if (method === 'save') {
        if (!isObject(args[0])) return refuse('Save needs an object.');
        return reply(id, { ok: true, result: await api.save(args[0]) });
      }
      if (method === 'remove') {
        if (typeof args[0] !== 'string') return refuse('Remove needs an id.');
        return reply(id, { ok: true, result: await api.remove(args[0]) });
      }
      return reply(id, { ok: true, result: await api.list() });
    } catch (error) {
      reply(id, { ok: false, error: messageOf(error) });
    }
  };
};
