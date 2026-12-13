import { describe, expect, it } from 'vitest';
import { compileTool, getRuntime } from '../agent.compile';

const good = `import { useState } from 'react';

type Props = { label?: string };

export default function App({ label = 'Count' }: Props) {
  const [n, setN] = useState<number>(0);
  return (
    <>
      <button onClick={() => setN(n + 1)}>{label}: {n}</button>
    </>
  );
}`;

describe('compileTool', () => {
  it('compiles TSX with types, hooks and fragments into one script', async () => {
    const result = await compileTool(good);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.js).toContain('__tool');
    expect(result.js).toContain('window.React');
    expect(result.js).not.toContain('from "react"');
    expect(result.js.length).toBeLessThan(5_000);
  });

  it(
    'runs against a React global and exposes the default component',
    { timeout: 30_000 },
    async () => {
      const result = await compileTool(good);
      if (!result.ok) throw new Error('compile failed');
      const runtime = await getRuntime();
      const sandbox = new Function(
        'window',
        `${runtime.js}\n${result.js}\nreturn { win: window, tool: __tool };`,
      );

      const { win, tool } = sandbox({}) as {
        win: Record<string, unknown>;
        tool: { default: unknown };
      };

      expect(typeof tool.default).toBe('function');
      expect(typeof (win.React as { useState: unknown }).useState).toBe('function');
      expect(typeof win.__createRoot).toBe('function');
    },
  );

  it('rejects an import other than react, with a useful message', async () => {
    const result = await compileTool(
      `import _ from 'lodash';\nexport default function App() { return <div>{_.join(['a'], ',')}</div>; }`,
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0]).toMatchObject({ code: 'E_CODE_COMPILE' });
    expect(result.issues[0]?.message).toContain('lodash');
  });

  it('reports syntax errors with a line and column', async () => {
    const result = await compileTool(`export default function App() { return <div>; }`);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0]?.path).toMatch(/^source:1:/);
  });

  it('rejects a relative file import', async () => {
    const result = await compileTool(
      `import x from './other';\nexport default function App() { return <div>{x}</div>; }`,
    );

    expect(result.ok).toBe(false);
  });
});

describe('getRuntime', () => {
  it('builds React once and gives it a stable hash', { timeout: 30_000 }, async () => {
    const [a, b] = await Promise.all([getRuntime(), getRuntime()]);

    expect(a).toBe(b);
    expect(a.js).toContain('__createRoot');
    expect(a.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(a.js.length).toBeGreaterThan(50_000);
  });
});
