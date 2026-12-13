// The client's IP address, for rate limits only (owner: M1).
// In staging and production the app is reachable only through Caddy (docs/security, infra),
// and Caddy replaces any X-Forwarded-For sent by the client with the address it saw. So the
// last entry is the one our own proxy wrote; earlier entries are whatever the client claimed.
// Without a proxy (local development) the value can be spoofed, which only affects dev limits.
export function clientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  const last = forwarded?.split(',').at(-1)?.trim();
  return last || headers.get('x-real-ip')?.trim() || 'unknown';
}
