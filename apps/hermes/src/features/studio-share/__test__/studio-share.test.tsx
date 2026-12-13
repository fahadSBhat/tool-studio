import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudioShare } from '../studio-share';

vi.mock('@/config', () => ({ getEnvs: () => ({ host: 'http://localhost:3001' }) }));

const setClipboard = (writeText: (text: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

const openWithLink = () => {
  render(<StudioShare open onOpenChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Create link' }));
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('share dialog copy button', () => {
  it('shows a loading state, then Copied, then goes back to Copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    openWithLink();

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    const busy = screen.getByRole('button', { name: 'Copying' });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    expect(busy.getAttribute('aria-busy')).toBe('true');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/s/'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
  });

  it('returns to Copy and never shows Copied when copying fails', async () => {
    setClipboard(vi.fn().mockRejectedValue(new Error('denied')));
    document.execCommand = vi.fn().mockReturnValue(false);
    openWithLink();

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Copy' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });
});
