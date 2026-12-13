import { EXAMPLE_SPECS } from '@studio/daedalus';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Plan, Version } from '@/types/studio';

import { BrowserChrome } from '../studio-preview.components';

const plan: Plan = {
  title: 'A loan EMI calculator',
  summary: 'Monthly payment for a loan',
  features: [],
  fields: [],
  layout: 'Form with a result panel',
  sketch: '',
  diagram: '',
  assumptions: [],
  outOfScope: [],
};

const version = (number: number, prompt: string, engine?: 'langgraph' | 'adk'): Version => ({
  kind: 'SPEC',
  number,
  prompt,
  plan,
  spec: EXAMPLE_SPECS[0]!.spec,
  createdAt: '2026-12-13T10:00:00.000Z',
  ...(engine
    ? {
        metrics: {
          engine,
          durationMs: 1000,
          llmCalls: 1,
          inputTokens: 10,
          outputTokens: 5,
          repairs: 0,
        },
      }
    : {}),
});

const versions = [
  version(1, 'a loan calculator', 'adk'),
  version(2, 'add a down payment field', 'langgraph'),
  version(3, 'Restored v1'),
];

// Radix menus measure and observe elements, which jsdom does not implement.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
});

afterEach(cleanup);

const chrome = (props: Partial<React.ComponentProps<typeof BrowserChrome>> = {}) =>
  render(
    <BrowserChrome
      address="tool-2.preview/v2"
      badge="v2"
      versions={versions}
      current={2}
      onSelectVersion={() => {}}
      onReload={() => {}}
      {...props}
    />,
  );

const open = () => {
  const trigger = screen.getByRole('button', { name: 'Choose a version' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  return trigger;
};

describe('version picker', () => {
  it('shows the current version on a button that can be opened', () => {
    chrome();

    const trigger = screen.getByRole('button', { name: 'Choose a version' });

    expect(trigger.textContent).toBe('v2');
  });

  it('lists every version, newest first, with what each one was asked for', () => {
    chrome();
    open();

    const items = screen.getAllByRole('menuitem');

    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('v3'),
      expect.stringContaining('v2'),
      expect.stringContaining('v1'),
    ]);
    expect(items[0]!.textContent).toContain('Restored v1');
    expect(items[1]!.textContent).toContain('add a down payment field');
    expect(items[2]!.textContent).toContain('a loan calculator');
  });

  it('marks the latest version and the one being viewed', () => {
    chrome();
    open();

    const [newest, viewed] = screen.getAllByRole('menuitem');

    expect(newest!.textContent).toContain('latest');
    expect(viewed!.textContent).toContain('viewing');
    expect(viewed!.getAttribute('aria-current')).toBe('true');
    expect(newest!.getAttribute('aria-current')).toBeNull();
  });

  it('shows which engine built a version, when it is known', () => {
    chrome();
    open();

    const items = screen.getAllByRole('menuitem');

    expect(within(items[1]!).getByText('LangGraph')).toBeTruthy();
    expect(within(items[2]!).getByText('Google ADK')).toBeTruthy();
    expect(items[0]!.textContent).not.toMatch(/LangGraph|Google ADK/);
  });

  it('previews the version you choose', () => {
    const onSelectVersion = vi.fn();
    chrome({ onSelectVersion });
    open();

    fireEvent.click(screen.getAllByRole('menuitem')[2]!);

    expect(onSelectVersion).toHaveBeenCalledWith(1);
  });

  it('falls back to a plain badge when there is no list to show', () => {
    chrome({ versions: undefined });

    expect(screen.queryByRole('button', { name: 'Choose a version' })).toBeNull();
    expect(screen.getByText('v2')).toBeTruthy();
  });

  it('shows nothing for the version before a tool exists', () => {
    chrome({ badge: undefined, versions: [], current: undefined });

    expect(screen.queryByRole('button', { name: 'Choose a version' })).toBeNull();
  });
});
