import type { Metadata } from 'next';

import { VerifyEmail } from '@/features/verify-email';

export const metadata: Metadata = { referrer: 'no-referrer' };

const VerifyEmailPage = async ({ searchParams }: { searchParams: Promise<{ token?: string }> }) => {
  const { token } = await searchParams;
  return <VerifyEmail token={token} />;
};

export default VerifyEmailPage;
