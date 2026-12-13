// Request middleware. Shared file with two owners (docs/execution/README.md, shared files):
//   M1 owns the SECURITY section (nonce-based Content Security Policy).
//   M2 owns the AUTH section (redirect for signed-out users, D1-M2-05).
// The middleware only checks that a session cookie exists. Whether the session is valid, and
// whether the user is PENDING, is decided on the server (requireUser / requireRole).
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/lib/cookies';

function contentSecurityPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV !== 'production';
  const https = (process.env.APP_URL ?? '').startsWith('https://');
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

const PUBLIC_PATHS = [
  '/sign-in',
  '/sign-up',
  '/set-password',
  '/forgot-password',
  '/confirm-email',
  '/api/health',
];
const DEV_USER_COOKIE = 'tl_dev_user';

const matches = (pathname: string, prefixes: string[]) =>
  prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export function middleware(request: NextRequest) {
  // ── SECURITY (M1) ──────────────────────────────────────────────
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp); // lets Next.js put the nonce on its own scripts

  // ── AUTH (M2, D1-M2-05) ────────────────────────────────────────
  const { pathname } = request.nextUrl;
  const devLogin = process.env.ALLOW_DEV_LOGIN === 'true' && process.env.NODE_ENV !== 'production';
  const signedIn =
    !!request.cookies.get(SESSION_COOKIE)?.value ||
    (devLogin && !!request.cookies.get(DEV_USER_COOKIE)?.value);
  const open = matches(pathname, PUBLIC_PATHS) || (devLogin && matches(pathname, ['/dev']));

  const response =
    !signedIn && !open
      ? NextResponse.redirect(new URL('/sign-in', request.url))
      : NextResponse.next({ request: { headers: requestHeaders } });
  // Security headers stay on every response, redirects included.
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [{ source: '/((?!_next/static|_next/image|favicon.ico).*)' }],
};
