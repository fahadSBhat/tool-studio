import { redirect } from 'next/navigation';

import { ROUTES } from '@/constants/routes';
import { SetPassword } from '@/features/set-password';
import { getMe } from '@/services/user';
import { getServerContext } from '@/utils/server-context';

const SetPasswordPage = async () => {
  const user = await getMe(await getServerContext()).catch(() => null);
  if (!user) redirect(ROUTES.login);
  if (user.hasPassword) redirect(ROUTES.dashboard);
  return <SetPassword email={user.email ?? ''} />;
};

export default SetPasswordPage;
