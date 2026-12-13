import { EXAMPLE_SPECS } from '@studio/daedalus';
import { QueryClient, QueryClientProvider } from '@studio/hephaestus/query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { listRecords, saveRecord } from '@/features/studio/studio.services';

import { ToolRenderer } from '../tool-renderer';

vi.mock('@/features/studio/studio.services', () => ({
  listRecords: vi.fn(),
  saveRecord: vi.fn(),
  deleteRecord: vi.fn(),
}));

const spec = (id: string) => EXAMPLE_SPECS.find((entry) => entry.id === id)!.spec;

const wrap = (node: ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {node}
  </QueryClientProvider>
);

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ToolRenderer', () => {
  it('shows live results from the spec and updates them as inputs change', () => {
    render(wrap(<ToolRenderer spec={spec('discount-tax')} toolId={null} />));

    expect(screen.getByTestId('result-final').textContent).toBe('$103.68');

    fireEvent.change(screen.getByLabelText('Price'), { target: { value: '200' } });

    expect(screen.getByTestId('result-final').textContent).toBe('$172.80');
  });

  it('shows no saving controls for a tool that does not store results', () => {
    render(wrap(<ToolRenderer spec={spec('tip-split')} toolId="t1" />));

    expect(screen.queryByRole('button', { name: 'Save result' })).toBeNull();
    expect(listRecords).not.toHaveBeenCalled();
  });

  it('saves the inputs and the note, then lists what the server returns', async () => {
    vi.mocked(listRecords).mockResolvedValue({ items: [] });
    vi.mocked(saveRecord).mockResolvedValue({
      id: 'r1',
      authorName: 'Guest-1a2b',
      versionNumber: 1,
      data: {},
      createdAt: '2026-12-13T10:00:00.000Z',
    });
    render(wrap(<ToolRenderer spec={spec('loan-emi')} toolId="t1" />));

    expect(await screen.findByText('Nothing saved yet.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'house' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save result' }));

    await waitFor(() => expect(saveRecord).toHaveBeenCalledTimes(1));
    expect(saveRecord).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({
        inputs: expect.objectContaining({ amount: 250000, months: 36 }),
        extra: { note: 'house' },
      }),
    );
  });

  it('shows a saved result with its author name', async () => {
    vi.mocked(listRecords).mockResolvedValue({
      items: [
        {
          id: 'r1',
          authorName: 'Ada',
          versionNumber: 1,
          data: { outputs: { emi: 8884.88, total: 106618.55 } },
          createdAt: '2026-12-13T10:00:00.000Z',
        },
      ],
    });
    render(wrap(<ToolRenderer spec={spec('loan-emi')} toolId="t1" />));

    expect(await screen.findByText(/Ada ·/)).toBeTruthy();
    expect(screen.getByText(/\$8,884\.88/)).toBeTruthy();
  });
});
