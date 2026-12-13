import type { ReactNode } from 'react';

import { PublicHeader } from '@/components/layout/public-header';

const PublicLayout = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-screen flex-col">
    <PublicHeader />
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">{children}</main>
  </div>
);

export default PublicLayout;
