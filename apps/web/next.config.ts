import { resolve } from 'node:path';
import { config } from 'dotenv';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// One .env at the repo root for every package (see .env.example).
config({ path: resolve(__dirname, '../../.env'), quiet: true });

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// Security headers on every response (owner: M1). The CSP is set per request in src/middleware.ts.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  serverExternalPackages: ['@node-rs/argon2'],
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  transpilePackages: [
    '@timelab/contracts',
    '@timelab/rules',
    '@timelab/ui',
    '@timelab/i18n',
    '@timelab/db',
  ],
  typedRoutes: false,
  // forbidden() from next/navigation: a denied permission renders app/forbidden.tsx with a
  // real 403 status (D1-M2-05).
  experimental: {
    authInterrupts: true,
    // CSV import files are up to 2 MB (D2-M2-03); the default limit for an action is 1 MB.
    serverActions: { bodySizeLimit: '3mb' },
  },
};

export default withNextIntl(nextConfig);
