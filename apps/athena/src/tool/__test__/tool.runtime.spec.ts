import type { FastifyReply, FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { ToolController } from '../tool.controller';
import type { ToolService } from '../tool.service';

/** Just enough of a reply to see what the controller set. */
const fakeReply = () => {
  const headers: Record<string, string> = {};
  const reply = {
    headers,
    statusCode: 200,
    header(name: string, value: string) {
      headers[name] = value;
      return reply;
    },
    status(code: number) {
      reply.statusCode = code;
      return reply;
    },
  };
  return reply;
};

const call = (ifNoneMatch?: string) => {
  const reply = fakeReply();
  const request = { headers: ifNoneMatch ? { 'if-none-match': ifNoneMatch } : {} };
  const controller = new ToolController({} as ToolService);
  return {
    reply,
    result: controller.runtime(
      request as unknown as FastifyRequest,
      reply as unknown as FastifyReply,
    ),
  };
};

describe('the runtime endpoint', () => {
  it(
    'is checked on every load, with the bundle hash as its ETag, never cached blindly',
    { timeout: 30_000 },
    async () => {
      const { reply, result } = call();
      const runtime = await result;

      expect(reply.headers['Cache-Control']).toBe('private, no-cache');
      expect(reply.headers['Cache-Control']).not.toMatch(/max-age/);
      expect(reply.headers.ETag).toBe(`"${runtime?.hash}"`);
      expect(reply.statusCode).toBe(200);
      expect(runtime?.js.length).toBeGreaterThan(50_000);
    },
  );

  it('answers 304 with no body when the browser already holds this exact bundle', async () => {
    const first = call();
    const etag = first.reply.headers.ETag ?? (await first.result, first.reply.headers.ETag);

    const again = call(etag);

    expect(await again.result).toBeUndefined();
    expect(again.reply.statusCode).toBe(304);
  });

  it('sends the whole bundle when the browser holds a different one', async () => {
    const stale = call('"0000000000000000"');
    const runtime = await stale.result;

    expect(stale.reply.statusCode).toBe(200);
    expect(runtime?.js).toContain('__ui');
  });
});
