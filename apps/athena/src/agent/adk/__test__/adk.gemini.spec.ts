import { EXAMPLE_SPECS } from '@studio/daedalus';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILD_SYSTEM } from '../../agent.prompts';
import { AdkEngine } from '../adk.engine';
import { createGeminiFactory } from '../adk.model';

const loan = EXAMPLE_SPECS.find((entry) => entry.id === 'loan-emi')!.spec;

const geminiReply = (text: string) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 123, candidatesTokenCount: 45, totalTokenCount: 168 },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );

/**
 * The real Gemini client from ADK, with `fetch` stubbed so nothing leaves the machine. This is the only
 * test that exercises the real wire format, so it checks what Google would actually be sent.
 */
describe('ADK over the real Gemini client (fetch stubbed)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const build = async (reply: () => Response) => {
    const fetchMock = vi.fn((_url: string | URL | Request, _init?: RequestInit) =>
      Promise.resolve(reply()),
    );
    vi.stubGlobal('fetch', fetchMock);
    const engine = new AdkEngine(
      createGeminiFactory('test-key-not-real', { fast: 'model-fast', strong: 'model-strong' }),
    );
    const result = await engine.build({
      prompt: 'loan calculator',
      answers: [],
      plan: null,
      base: null,
    });
    return { result, fetchMock };
  };

  it('sends the strong model the build prompt in JSON mode and reads the reply and token counts', async () => {
    const { result, fetchMock } = await build(() => geminiReply(JSON.stringify(loan)));

    expect(result.spec).toEqual(loan);
    expect(result.metrics).toMatchObject({
      engine: 'adk',
      llmCalls: 1,
      inputTokens: 123,
      outputTokens: 45,
      repairs: 0,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('model-strong');
    expect(String(url)).toContain('generateContent');

    const body = JSON.parse(String(init?.body)) as {
      systemInstruction?: { parts?: { text?: string }[] };
      contents?: { role?: string; parts?: { text?: string }[] }[];
      generationConfig?: Record<string, unknown>;
    };
    const system = body.systemInstruction?.parts?.map((part) => part.text).join('') ?? '';
    expect(system).toContain(BUILD_SYSTEM);
    expect(body.contents).toHaveLength(1);
    expect(body.contents?.[0]?.role).toBe('user');
    expect(body.contents?.[0]?.parts?.[0]?.text).toContain(
      '<request>\nloan calculator\n</request>',
    );
    expect(body.generationConfig).toMatchObject({
      temperature: 0.2,
      maxOutputTokens: 16_384,
      responseMimeType: 'application/json',
    });
  });

  it('puts the API key in a header, not in the URL', async () => {
    const { fetchMock } = await build(() => geminiReply(JSON.stringify(loan)));

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).not.toContain('test-key-not-real');
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('test-key-not-real');
  });

  it('retries one busy answer from Google and then succeeds, without a repair', async () => {
    const replies = [
      () =>
        new Response(JSON.stringify({ error: { code: 503, message: 'high demand' } }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        }),
      () => geminiReply(JSON.stringify(loan)),
    ];
    const { result, fetchMock } = await build(() => replies.shift()!());

    expect(result.spec).toEqual(loan);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.metrics).toMatchObject({ repairs: 0, llmCalls: 1 });
  });

  it('reports a Google error as a failure, not as a bad draft', async () => {
    const reply = () =>
      new Response(JSON.stringify({ error: { code: 429, message: 'quota exceeded' } }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      });

    await expect(build(reply)).rejects.toThrow(/quota exceeded|429/);
  });
});
