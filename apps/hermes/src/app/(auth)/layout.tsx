import { ThemeToggle } from '@studio/iris/components/theme-toggle';
import type { ReactNode } from 'react';

const AuthLayout = ({ children }: { children: ReactNode }) => (
  <main className="relative flex min-h-screen items-center justify-center px-4">
    <div className="absolute top-4 right-4">
      <ThemeToggle />
    </div>
    {children}
  </main>
);

export default AuthLayout;
