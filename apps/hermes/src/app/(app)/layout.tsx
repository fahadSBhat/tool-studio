import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { AppHeader } from '@/components/layout/app-header';
import { ROUTES } from '@/constants/routes';
import { getMe } from '@/services/user';
import { GlobalStoreProvider } from '@/store/global';
import { getServerContext } from '@/utils/server-context';

const AppLayout = async ({ children }: { children: ReactNode }) => {
  const user = await getMe(await getServerContext()).catch(() => null);
  if (!user) redirect(ROUTES.login);
  if (user.kind === 'MEMBER' && !user.hasPassword) redirect(ROUTES.setPassword);

  return (
    <GlobalStoreProvider initialState={{ user }}>
      <AppHeader />
      {children}
    </GlobalStoreProvider>
  );
};

export default AppLayout;
