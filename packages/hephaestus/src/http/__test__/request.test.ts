import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { NETWORK_ERROR_MESSAGE } from '../error-message';
import { HttpRequestError, configureHttp, http } from '../request';

const fetchMock = vi.fn();
const onError = vi.fn();
const responseSchema = z.object({ ok: z.boolean() });

const reply = (status: number, body?: unknown) =>
  Promise.resolve(new Response(body === undefined ? 'not json' : JSON.stringify(body), { status }));

beforeEach(() => {
  fetchMock.mockReset();
  onError.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  configureHttp({ baseUrl: 'http://api.test', onError, onUnauthorized: undefined });
});

afterEach(() => vi.unstubAllGlobals());

describe('http request errors', () => {
  it('uses the message from the API response', async () => {
    fetchMock.mockReturnValue(
      reply(409, { message: 'An account with this email already exists. Sign in instead.' }),
    );

    const failure = await http.post({ url: '/x', data: {}, responseSchema }).catch((e) => e);

    expect(failure).toBeInstanceOf(HttpRequestError);
    expect((failure as HttpRequestError).message).toBe(
      'An account with this email already exists. Sign in instead.',
    );
    expect((failure as HttpRequestError).status).toBe(409);
    expect(onError).toHaveBeenCalledWith(failure);
  });

  it('shows validation issues with their field', async () => {
    fetchMock.mockReturnValue(
      reply(400, {
        message: 'Validation failed',
        issues: [{ path: 'password', message: 'Use at least 10 characters' }],
      }),
    );

    const failure = await http.post({ url: '/x', data: {}, responseSchema }).catch((e) => e);

    expect((failure as HttpRequestError).message).toBe('password: Use at least 10 characters');
  });

  it('gives a readable message when the response is not JSON', async () => {
    fetchMock.mockReturnValue(reply(502));

    const failure = await http.get({ url: '/x', responseSchema }).catch((e) => e);

    expect((failure as HttpRequestError).message).toBe(
      'Something went wrong on our side. Try again in a moment.',
    );
  });

  it('reports a network failure instead of throwing a raw error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const failure = await http.get({ url: '/x', responseSchema }).catch((e) => e);

    expect(failure).toBeInstanceOf(HttpRequestError);
    expect((failure as HttpRequestError).message).toBe(NETWORK_ERROR_MESSAGE);
    expect(onError).toHaveBeenCalledOnce();
  });

  it('returns the parsed body on success without calling onError', async () => {
    fetchMock.mockReturnValue(reply(200, { ok: true }));

    await expect(http.get({ url: '/x', responseSchema })).resolves.toEqual({ ok: true });
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('http 401 handling', () => {
  const onUnauthorized = vi.fn();

  beforeEach(() => {
    onUnauthorized.mockReset();
    configureHttp({ onUnauthorized });
  });

  it('does not refresh or redirect when a credential route answers 401', async () => {
    fetchMock.mockReturnValue(reply(401, { message: 'Invalid or expired code' }));

    const failure = await http
      .post({ url: '/api/v1/auth/otp/verify', data: {}, responseSchema })
      .catch((e) => e);

    expect((failure as HttpRequestError).message).toBe('Invalid or expired code');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('refreshes and redirects when a normal route answers 401', async () => {
    fetchMock.mockReturnValue(reply(401, { message: 'Unauthorized' }));

    await http.get({ url: '/api/v1/tools', responseSchema }).catch((e) => e);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://api.test/api/v1/auth/refresh');
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('still refreshes when /auth/me answers 401', async () => {
    fetchMock.mockReturnValue(reply(401, { message: 'Unauthorized' }));

    await http.get({ url: '/api/v1/auth/me', responseSchema }).catch((e) => e);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
