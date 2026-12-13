import type { Metadata } from 'next';

import { ResetPassword } from '@/features/reset-password';

export const metadata: Metadata = { referrer: 'no-referrer' };

const ResetPasswordPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) => {
  const { token } = await searchParams;
  return <ResetPassword token={token} />;
};

export default ResetPasswordPage;
