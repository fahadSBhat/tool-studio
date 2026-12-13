import { EXAMPLE_SPECS } from '@studio/daedalus';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Comparison, Plan, Version } from '@/types/studio';

import { ComparePreview } from '../studio-preview.compare';

// The real renderers are covered by their own tests; here they only say which version they were given.
vi.mock('@/features/tool-renderer', () => ({
  ToolRenderer: ({ spec }: { spec: { title: string } }) => (
    <div data-testid="tool">{spec.title}</div>
  ),
}));
vi.mock('@/features/tool-sandbox', () => ({
  ToolSandbox: ({ title }: { title: string }) => <div data-testid="tool">{title}</div>,
}));

const plan: Plan = {
  title: 'Loan EMI calculator',
  summary: 'Monthly payment for a loan',
  features: [],
  fields: [],
  layout: 'Form with a result panel',
  sketch: '',
  diagram: '',
  assumptions: [],
  outOfScope: [],
};

const spec = EXAMPLE_SPECS[0]!.spec;

const built = (number: number, engine: 'langgraph' | 'adk', title: string): Version => ({
  kind: 'SPEC',
  number,
  prompt: 'a loan calculator',
  plan,
  spec: { ...spec, title },
  createdAt: '2026-12-13T10:00:00.000Z',
  metrics: {
    engine,
    durationMs: engine === 'adk' ? 2400 : 1800,
    llmCalls: engine === 'adk' ? 2 : 1,
    inputTokens: 1000,
    outputTokens: 500,
    repairs: 0,
  },
});

const versions = [built(1, 'langgraph', 'Made by LangGraph'), built(2, 'adk', 'Made by ADK')];

const compare = (overrides: Partial<Comparison> = {}): Comparison => ({
  versions: { langgraph: 1, adk: 2 },
  failed: {},
  view: 'both',
  ...overrides,
});

afterEach(cleanup);

const show = (props: Partial<React.ComponentProps<typeof ComparePreview>> = {}) => {
  const handlers = { onView: vi.fn(), onKeep: vi.fn(), onClose: vi.fn() };
  render(
    <ComparePreview compare={compare()} versions={versions} toolId="t1" {...handlers} {...props} />,
  );
  return handlers;
};

describe('compare preview', () => {
  it('shows both engines side by side, each with its own result', () => {
    show();

    const langgraph = screen.getByRole('region', { name: 'LangGraph' });
    const adk = screen.getByRole('region', { name: 'Google ADK' });

    expect(within(langgraph).getByTestId('tool').textContent).toBe('Made by LangGraph');
    expect(within(adk).getByTestId('tool').textContent).toBe('Made by ADK');
  });

  it('labels each result with its version and what it cost', () => {
    show();

    const langgraph = screen.getByRole('region', { name: 'LangGraph' });
    const adk = screen.getByRole('region', { name: 'Google ADK' });

    expect(langgraph.textContent).toContain('v1');
    expect(langgraph.textContent).toContain('LangGraph · 1.8s · 1 model call');
    expect(adk.textContent).toContain('v2');
    expect(adk.textContent).toContain('Google ADK · 2.4s · 2 model calls');
  });

  it('shows only the LangGraph result in the LangGraph view', () => {
    show({ compare: compare({ view: 'langgraph' }) });

    expect(screen.getByRole('region', { name: 'LangGraph' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Google ADK' })).toBeNull();
    expect(screen.getByTestId('tool').textContent).toBe('Made by LangGraph');
  });

  it('shows only the ADK result in the ADK view', () => {
    show({ compare: compare({ view: 'adk' }) });

    expect(screen.queryByRole('region', { name: 'LangGraph' })).toBeNull();
    expect(screen.getByTestId('tool').textContent).toBe('Made by ADK');
  });

  it('offers a switch between LangGraph, Google ADK and side by side', () => {
    const { onView } = show();

    const options = screen.getAllByRole('radio').map((option) => option.textContent);
    fireEvent.click(screen.getByRole('radio', { name: 'Google ADK' }));
    fireEvent.click(screen.getByRole('radio', { name: 'LangGraph' }));

    expect(options).toEqual(['LangGraph', 'Google ADK', 'Side by side']);
    expect(onView.mock.calls.map(([view]) => view)).toEqual(['adk', 'langgraph']);
  });

  it('keeps the version of the engine whose button you press', () => {
    const { onKeep } = show();

    fireEvent.click(
      within(screen.getByRole('region', { name: 'LangGraph' })).getByRole('button', {
        name: 'Keep this one',
      }),
    );
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Google ADK' })).getByRole('button', {
        name: 'Keep this one',
      }),
    );

    expect(onKeep.mock.calls.map(([number]) => number)).toEqual([1, 2]);
  });

  it('goes back to the single view', () => {
    const { onClose } = show();

    fireEvent.click(screen.getByRole('button', { name: 'Single view' }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('says why an engine could not build it, instead of an empty pane', () => {
    show({
      compare: compare({
        versions: { langgraph: 1 },
        failed: { adk: 'The assistant is not available right now.' },
      }),
    });

    const adk = screen.getByRole('region', { name: 'Google ADK' });

    expect(adk.textContent).toContain(
      'Google ADK could not build this: The assistant is not available right now.',
    );
    expect(within(adk).queryByRole('button', { name: 'Keep this one' })).toBeNull();
    expect(screen.getByRole('region', { name: 'LangGraph' }).textContent).toContain(
      'Made by LangGraph',
    );
  });
});
