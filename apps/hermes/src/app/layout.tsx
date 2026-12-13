import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';

import { Providers } from '@/providers';
import '@/styles/globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: { default: 'Tool Studio', template: '%s | Tool Studio' },
  description: 'Describe a small tool in plain English and get a working, shareable one.',
};

const RootLayout = ({ children }: { children: ReactNode }) => (
  <html lang="en" suppressHydrationWarning>
    <body className={`${inter.variable} font-sans antialiased`}>
      <Providers>{children}</Providers>
    </body>
  </html>
);

export default RootLayout;
