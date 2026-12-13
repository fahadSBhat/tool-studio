import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpRequestError } from '../request';
import { putToSignedUrl } from '../upload';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('putToSignedUrl', () => {
  it('sends the file with its type and without credentials', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    const file = new Blob(['hello'], { type: 'image/png' });

    await putToSignedUrl('https://bucket.test/object?sig=1', file);

    expect(fetchMock).toHaveBeenCalledWith('https://bucket.test/object?sig=1', {
      method: 'PUT',
      credentials: 'omit',
      headers: { 'Content-Type': 'image/png' },
      body: file,
    });
  });

  it('throws an HttpRequestError on a failed response', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    await expect(
      putToSignedUrl('https://bucket.test/object', new Blob(['x'], { type: 'image/png' })),
    ).rejects.toMatchObject({ name: 'HttpRequestError', status: 403 });
  });

  it('throws a network error when the request cannot be sent', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed'));

    const error = await putToSignedUrl(
      'https://bucket.test/object',
      new Blob(['x'], { type: 'image/png' }),
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(HttpRequestError);
    expect((error as HttpRequestError).status).toBe(0);
  });
});
