// Single-use tokens (email confirmation, password reset, Direction invitation).
// Only the SHA-256 hash is stored; the raw token travels once, in the link.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export const TOKEN_TTL_HOURS = { CONFIRM: 24, RESET: 1, INVITE: 72 } as const;
