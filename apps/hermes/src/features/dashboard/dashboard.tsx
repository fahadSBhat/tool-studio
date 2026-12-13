'use client';

import { Button } from '@studio/iris/components/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@studio/iris/components/card';
import Link from 'next/link';

import { ROUTES } from '@/constants/routes';
import { useUser } from '@/store/global';

export const Dashboard = () => {
  const user = useUser();
  const isGuest = user?.kind === 'GUEST';

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-8">
      <Card>
        <CardHeader>
          <CardTitle>{isGuest ? 'Welcome, guest' : 'Welcome back'}</CardTitle>
          <CardDescription data-testid="session-summary">
            {isGuest ? 'Guest session' : user?.email} · {user?.kind} · {user?.role}
          </CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Build a tool</CardTitle>
          <CardDescription>Describe a small tool and get a working one.</CardDescription>
          <Button asChild className="w-fit">
            <Link href={ROUTES.studio}>Open the studio</Link>
          </Button>
        </CardHeader>
      </Card>
      {isGuest ? (
        <Card>
          <CardHeader>
            <CardTitle>Keep your work</CardTitle>
            <CardDescription>
              Create an account to keep your tools across devices. Everything you made as a guest
              stays yours.
            </CardDescription>
            <Button asChild className="w-fit">
              <Link href={ROUTES.signup}>Create an account</Link>
            </Button>
          </CardHeader>
        </Card>
      ) : null}
    </section>
  );
};
