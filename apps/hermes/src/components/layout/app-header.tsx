import { ThemeToggle } from '@studio/iris/components/theme-toggle';
import Link from 'next/link';

import { ROUTES } from '@/constants/routes';
import { LogoutButton } from '@/features/logout';

export const AppHeader = () => (
  <header className="border-b">
    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
      <Link href={ROUTES.dashboard} className="font-semibold tracking-tight">
        Tool Studio
      </Link>
      <nav className="text-muted-foreground flex items-center gap-4 text-sm">
        <Link href={ROUTES.dashboard} className="hover:text-foreground">
          Dashboard
        </Link>
        <Link href={ROUTES.studio} className="hover:text-foreground">
          Studio
        </Link>
        <ThemeToggle />
        <LogoutButton />
      </nav>
    </div>
  </header>
);
