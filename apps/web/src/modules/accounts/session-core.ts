// Session lifetimes (D1-M2-01, docs/security "Sessions"). Pure. Owner: M2.
// Privileged roles: 30 min idle, 8 h absolute. Everyone else: 8 h idle, 7 days absolute.
import type { Role } from '@timelab/contracts';
import { SESSION_LIFETIME, SESSION_SLIDE_EVERY_MS, isPrivileged } from './policy';

export function lifetimeFor(roles: readonly { role: Role }[]) {
  return isPrivileged(roles) ? SESSION_LIFETIME.privileged : SESSION_LIFETIME.standard;
}

/** Idle deadline for a new session or a slide, never past the absolute deadline. */
export function nextExpiry(createdAt: Date, roles: readonly { role: Role }[], now: Date): Date {
  const { idleMs, absoluteMs } = lifetimeFor(roles);
  return new Date(Math.min(now.getTime() + idleMs, createdAt.getTime() + absoluteMs));
}

export type SessionCheck = 'expired' | 'valid' | 'slide';

/**
 * Whether a stored session is still usable. The roles are the user's roles now, so a user who
 * became privileged gets the short lifetime at once (on top of the sessions closed at approval).
 */
export function checkSession(
  session: { expires: Date; createdAt: Date },
  roles: readonly { role: Role }[],
  now: Date,
): SessionCheck {
  const { idleMs, absoluteMs } = lifetimeFor(roles);
  const absoluteEnd = session.createdAt.getTime() + absoluteMs;
  // The stored deadline may come from a longer lifetime than the user's current one.
  const idleEnd = Math.min(session.expires.getTime(), now.getTime() + idleMs);
  if (now.getTime() >= absoluteEnd || now.getTime() >= idleEnd) return 'expired';
  const target = Math.min(now.getTime() + idleMs, absoluteEnd);
  const drift = target - session.expires.getTime();
  // Slide forward at most once a minute; pull back at once if the lifetime got shorter.
  return drift >= SESSION_SLIDE_EVERY_MS || drift < 0 ? 'slide' : 'valid';
}
