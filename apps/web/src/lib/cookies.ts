// Defaults for every cookie the app sets (owner: M1). Secure in production builds.
export const secureCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

// The session cookie. In production it carries the `__Host-` prefix, which makes the browser
// refuse it unless it is Secure, host-only and on path / (no subdomain can set or read it).
// Edge-safe: the middleware imports this too.
export const SESSION_COOKIE =
  process.env.NODE_ENV === 'production' ? '__Host-tl_session' : 'tl_session';
