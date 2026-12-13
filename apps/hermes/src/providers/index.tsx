'use client';

import { configureHttp } from '@studio/hephaestus/http';
import { QueryClientProvider, createQueryClient } from '@studio/hephaestus/query';
import { ThemeProvider } from '@studio/iris/components/theme-provider';
import { Toaster, toast } from '@studio/iris/components/toast';
import { useState, type ReactNode } from 'react';

import { ROUTES } from '@/constants/routes';

configureHttp({
  onError: (error) => toast.error(error.message),
  onUnauthorized: () => {
    if (typeof window !== 'undefined') window.location.assign(ROUTES.login);
  },
});

export const Providers = ({ children }: { children: ReactNode }) => {
  const [queryClient] = useState(createQueryClient);

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster richColors />
      </QueryClientProvider>
    </ThemeProvider>
  );
};
