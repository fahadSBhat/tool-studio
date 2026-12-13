import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    '@studio/daedalus',
    '@studio/iris',
    '@studio/hephaestus',
    '@studio/nike',
    '@studio/themis',
  ],
};

export default nextConfig;
