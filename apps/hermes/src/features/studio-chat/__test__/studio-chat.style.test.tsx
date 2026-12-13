import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { StylePicker } from '../studio-chat.components';

// Radix selects measure and observe elements, which jsdom does not implement.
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

const open = () => {
  const trigger = screen.getByRole('combobox', { name: 'Style' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  return trigger;
};

describe('style picker', () => {
  it('says when the planner will ask', () => {
    render(<StylePicker style={null} onStyle={() => {}} />);

    expect(screen.getByRole('combobox', { name: 'Style' }).textContent).toContain('Style: Ask me');
  });

  it('shows the remembered style', () => {
    render(<StylePicker style="Creative" onStyle={() => {}} />);

    expect(screen.getByRole('combobox', { name: 'Style' }).textContent).toContain(
      'Style: Creative',
    );
  });

  it('offers Ask me and each of the five styles', () => {
    render(<StylePicker style={null} onStyle={() => {}} />);
    open();

    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Ask me',
      'Modern',
      'Minimal',
      'Creative',
      'Professional',
      'Friendly',
    ]);
  });

  it('remembers the style you pick', () => {
    const onStyle = vi.fn();
    render(<StylePicker style={null} onStyle={onStyle} />);
    open();

    fireEvent.keyDown(screen.getByRole('option', { name: 'Minimal' }), { key: 'Enter' });

    expect(onStyle).toHaveBeenCalledWith('Minimal');
  });

  it('goes back to being asked when you choose Ask me', () => {
    const onStyle = vi.fn();
    render(<StylePicker style="Modern" onStyle={onStyle} />);
    open();

    fireEvent.keyDown(screen.getByRole('option', { name: 'Ask me' }), { key: 'Enter' });

    expect(onStyle).toHaveBeenCalledWith(null);
  });

  it('cannot be changed while a request is running', () => {
    render(<StylePicker style={null} onStyle={() => {}} disabled />);

    expect((screen.getByRole('combobox', { name: 'Style' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
