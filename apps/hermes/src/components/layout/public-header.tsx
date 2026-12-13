import { buttonVariants } from '@studio/iris/components/button';
import { ThemeToggle } from '@studio/iris/components/theme-toggle';
import { cn } from '@studio/iris/lib/utils';
import Link from 'next/link';

import { ROUTES } from '@/constants/routes';

export const PublicHeader = () => (
  <header className="border-b">
    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
      <Link href={ROUTES.home} className="font-semibold tracking-tight">
        Tool Studio
      </Link>
      <nav className="flex items-center gap-4 text-sm">
        <Link href={ROUTES.signup} className="text-muted-foreground hover:text-foreground">
          Create account
        </Link>
        <Link href={ROUTES.login} className={cn(buttonVariants({ size: 'sm' }))}>
          Sign in
        </Link>
        <ThemeToggle />
      </nav>
    </div>
  </header>
);
