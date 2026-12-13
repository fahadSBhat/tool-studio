import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SetPasswordForm } from '../set-password.components';

afterEach(cleanup);

const MISMATCH = 'Passwords do not match';

describe('SetPasswordForm', () => {
  it('clears the mismatch message once the password is changed to match', async () => {
    const onSubmit = vi.fn();
    render(<SetPasswordForm onSubmit={onSubmit} isPending={false} />);

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'First-long-password' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'Second-long-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText(MISMATCH)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Second-long-password' },
    });

    await waitFor(() => expect(screen.queryByText(MISMATCH)).toBeNull());
  });

  it('submits when both fields match', async () => {
    const onSubmit = vi.fn();
    render(<SetPasswordForm onSubmit={onSubmit} isPending={false} />);

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Matching-password-1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'Matching-password-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});
