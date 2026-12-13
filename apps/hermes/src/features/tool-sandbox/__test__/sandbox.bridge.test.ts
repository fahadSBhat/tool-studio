import { describe, expect, it, vi } from 'vitest';

import { createBridge } from '../sandbox.bridge';
import { BRIDGE_LIMITS } from '../tool-sandbox.constants';

const setup = (overrides: { now?: () => number } = {}) => {
  const frame = { postMessage: vi.fn() };
  const api = {
    save: vi.fn().mockResolvedValue({ id: 'r1' }),
    list: vi.fn().mockResolvedValue([{ id: 'r1' }]),
    remove: vi.fn().mockResolvedValue(undefined),
  };
  const onFlood = vi.fn();
  const handle = createBridge({ frameWindow: () => frame, api, onFlood, ...overrides });
  const send = (data: unknown, from: unknown = frame, origin = 'null'): Promise<void> =>
    handle({ source: from as never, origin, data });
  return { frame, api, onFlood, send };
};

const call = (id: string, method: string, args: unknown[] = []) => ({
  __toolStore: 1,
  id,
  method,
  args,
});

describe('toolStore bridge', () => {
  it('saves, lists and removes for the tool and replies with the result', async () => {
    const { frame, api, send } = setup();

    await send(call('a', 'save', [{ text: 'milk' }]));
    await send(call('b', 'list'));
    await send(call('c', 'remove', ['r1']));

    expect(api.save).toHaveBeenCalledWith({ text: 'milk' });
    expect(api.remove).toHaveBeenCalledWith('r1');
    expect(frame.postMessage).toHaveBeenNthCalledWith(
      1,
      { __toolStore: 1, id: 'a', ok: true, result: { id: 'r1' } },
      '*',
    );
    expect(frame.postMessage).toHaveBeenNthCalledWith(
      2,
      { __toolStore: 1, id: 'b', ok: true, result: [{ id: 'r1' }] },
      '*',
    );
  });

  it('ignores messages that did not come from the tool frame', async () => {
    const { frame, api, send } = setup();

    await send(call('a', 'save', [{ x: 1 }]), { postMessage: vi.fn() });
    await send(call('a', 'save', [{ x: 1 }]), null);

    expect(api.save).not.toHaveBeenCalled();
    expect(frame.postMessage).not.toHaveBeenCalled();
  });

  it('ignores messages whose origin is not the sandbox opaque origin', async () => {
    const { api, send } = setup();

    await send(call('a', 'save', [{ x: 1 }]), undefined, 'https://evil.example');
    await send(call('a', 'save', [{ x: 1 }]), undefined, window.location.origin);

    expect(api.save).not.toHaveBeenCalled();
  });

  it.each([
    ['not an object', 'hello'],
    ['array', [1, 2]],
    ['missing marker', { id: 'a', method: 'list', args: [] }],
    ['wrong marker', { __toolStore: 2, id: 'a', method: 'list', args: [] }],
    ['missing id', { __toolStore: 1, method: 'list', args: [] }],
    ['empty id', { __toolStore: 1, id: '', method: 'list', args: [] }],
    ['long id', { __toolStore: 1, id: 'x'.repeat(41), method: 'list', args: [] }],
  ])('ignores a malformed message: %s', async (_name, data) => {
    const { frame, api, send } = setup();

    await send(data);

    expect(frame.postMessage).not.toHaveBeenCalled();
    expect(api.list).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown method', call('a', 'fetch', ['https://evil.example'])],
    ['method from the prototype', call('a', 'constructor', [])],
    ['args not an array', { __toolStore: 1, id: 'a', method: 'save', args: { x: 1 } }],
    ['save without an object', call('a', 'save', ['text'])],
    ['save with an array', call('a', 'save', [[1, 2]])],
    ['remove without an id', call('a', 'remove', [42])],
  ])('refuses %s', async (_name, data) => {
    const { frame, api, send } = setup();

    await send(data);

    expect(api.save).not.toHaveBeenCalled();
    expect(api.remove).not.toHaveBeenCalled();
    expect(frame.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ ok: false, id: 'a' }),
      '*',
    );
  });

  it('refuses a payload over the size limit without calling the API', async () => {
    const { frame, api, send } = setup();

    await send(call('a', 'save', [{ text: 'x'.repeat(BRIDGE_LIMITS.maxBytes + 1) }]));

    expect(api.save).not.toHaveBeenCalled();
    expect(frame.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ ok: false, error: expect.stringContaining('too much data') }),
      '*',
    );
  });

  it('turns an API failure into an error reply with only its message', async () => {
    const { frame, api, send } = setup();
    api.save.mockRejectedValue(new Error('You are saving too quickly.'));

    await send(call('a', 'save', [{ text: 'x' }]));

    expect(frame.postMessage).toHaveBeenCalledWith(
      { __toolStore: 1, id: 'a', ok: false, error: 'You are saving too quickly.' },
      '*',
    );
  });

  it('rate limits calls and recovers when the window passes', async () => {
    let at = 1_000;
    const { api, frame, send } = setup({ now: () => at });

    for (let index = 0; index < BRIDGE_LIMITS.maxCalls; index += 1) {
      await send(call(`c${index}`, 'list'));
    }
    await send(call('over', 'list'));

    expect(api.list).toHaveBeenCalledTimes(BRIDGE_LIMITS.maxCalls);
    expect(frame.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'over', ok: false }),
      '*',
    );

    at += BRIDGE_LIMITS.windowMs + 1;
    await send(call('later', 'list'));

    expect(api.list).toHaveBeenCalledTimes(BRIDGE_LIMITS.maxCalls + 1);
  });

  it('stops the frame after it keeps sending refused calls', async () => {
    const { onFlood, send } = setup();

    for (let index = 0; index < BRIDGE_LIMITS.maxRefused; index += 1) {
      await send(call(`x${index}`, 'nope'));
    }

    expect(onFlood).toHaveBeenCalled();
  });

  it('does nothing when the frame is gone', async () => {
    const api = { save: vi.fn(), list: vi.fn(), remove: vi.fn() };
    const handle = createBridge({ frameWindow: () => null, api, onFlood: vi.fn() });

    await handle({ source: null, origin: 'null', data: call('a', 'list') });

    expect(api.list).not.toHaveBeenCalled();
  });
});
