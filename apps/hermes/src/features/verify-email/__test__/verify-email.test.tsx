import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VerifyEmail } from '../verify-email';

const mutate = vi.fn();
const replace = vi.fn();
const mutation = { isPending: false, isSuccess: false, isError: false };
const preview = {
  isPending: false,
  isError: false,
  data: { email: 'person@example.com' } as { email: string } | undefined,
};

vi.mock('../verify-email.query', () => ({
  useVerifyEmailMutation: () => ({ mutate, ...mutation }),
  useVerifyEmailPreviewQuery: () => preview,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const BUTTON = 'Create my account';

beforeEach(() => {
  mutate.mockReset();
  replace.mockReset();
  Object.assign(mutation, { isPending: false, isSuccess: false, isError: false });
  Object.assign(preview, {
    isPending: false,
    isError: false,
    data: { email: 'person@example.com' },
  });
  window.history.replaceState(null, '', '/verify-email?token=abc.def.ghi');
});

afterEach(cleanup);

describe('VerifyEmail', () => {
  it('shows the email the link is for and waits for a click', () => {
    render(<VerifyEmail token="abc.def.ghi" />);

    expect(screen.getByText('person@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: BUTTON })).toBeTruthy();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('shows no button while the link is still being checked', () => {
    Object.assign(preview, { isPending: true, data: undefined });
    render(<VerifyEmail token="abc.def.ghi" />);

    expect(screen.getByText('Checking your link')).toBeTruthy();
    expect(screen.queryByRole('button', { name: BUTTON })).toBeNull();
  });

  it('creates the account when the button is clicked and moves on to set the password', () => {
    render(<VerifyEmail token="abc.def.ghi" />);

    fireEvent.click(screen.getByRole('button', { name: BUTTON }));

    expect(mutate).toHaveBeenCalledWith('abc.def.ghi', expect.any(Object));
    const options = mutate.mock.calls[0]?.[1] as { onSuccess: () => void };
    options.onSuccess();
    expect(replace).toHaveBeenCalledWith('/set-password');
  });

  it('removes the token from the address bar', async () => {
    render(<VerifyEmail token="abc.def.ghi" />);

    await waitFor(() => expect(window.location.search).toBe(''));
  });

  it('disables the button while the request is running', () => {
    mutation.isPending = true;
    render(<VerifyEmail token="abc.def.ghi" />);

    expect((screen.getByRole('button', { name: BUTTON }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the invalid message when there is no token', () => {
    render(<VerifyEmail />);

    expect(screen.getByText('Link not valid')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign up again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: BUTTON })).toBeNull();
  });

  it('shows the invalid message when the preview rejects the link', () => {
    Object.assign(preview, { isError: true, data: undefined });
    render(<VerifyEmail token="abc.def.ghi" />);

    expect(screen.getByText('Link not valid')).toBeTruthy();
    expect(screen.queryByText('person@example.com')).toBeNull();
  });

  it('shows the invalid message when creating the account is rejected', () => {
    mutation.isError = true;
    render(<VerifyEmail token="abc.def.ghi" />);

    expect(screen.getByText('Link not valid')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeTruthy();
  });
});
