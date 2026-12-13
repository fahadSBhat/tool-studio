import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResetPasswordForm } from '../reset-password.components';

afterEach(cleanup);

describe('ResetPasswordForm', () => {
  it('shows the mismatch message and does not submit', async () => {
    const onSubmit = vi.fn();
    render(<ResetPasswordForm onSubmit={onSubmit} isPending={false} />);

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'First-long-password' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'Second-long-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    expect(await screen.findByText('Passwords do not match')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits when both fields match', async () => {
    const onSubmit = vi.fn();
    render(<ResetPasswordForm onSubmit={onSubmit} isPending={false} />);

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'Matching-password-1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'Matching-password-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});
