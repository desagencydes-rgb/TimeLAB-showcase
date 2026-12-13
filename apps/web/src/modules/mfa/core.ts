// Two-factor rules (D2-M1-01). Pure: no database, no Next.js. Owner: M1.
import type { Role, SecondFactorState } from '@timelab/contracts';
import { PRIVILEGED_ROLES } from '@/modules/accounts/policy';

/** Wrong codes in a row before the second factor locks. */
export const MFA_MAX_FAILURES = 5;
export const MFA_LOCK_MS = 15 * 60_000;
/** Time between a correct password and the code (enrolment included: installing an app). */
export const CHALLENGE_TTL_MS = 10 * 60_000;
/** Wrong codes one challenge allows before the password has to be typed again. */
export const CHALLENGE_MAX_ATTEMPTS = 5;
/** Failed codes per IP address in the window, whatever the account. */
export const MFA_IP_FAILURE_LIMIT = 30;
export const MFA_IP_WINDOW_MS = 15 * 60_000;
export const RECOVERY_CODE_COUNT = 10;

/**
 * The roles that must use a second factor. The privileged roles are a floor: the setting
 * `accounts.twoFactor.extraRoles` can add roles, never remove one.
 */
export function requiredRoles(extra: readonly string[] = []): Role[] {
  const set = new Set<string>(PRIVILEGED_ROLES);
  for (const r of extra) set.add(r);
  return [...set] as Role[];
}

export function secondFactorState(
  grantedRoles: readonly { role: Role }[],
  twoFactor: { enabledAt: Date | null } | null,
  extraRoles: readonly string[] = [],
): SecondFactorState {
  if (twoFactor?.enabledAt) return 'verify';
  const required = requiredRoles(extraRoles);
  return grantedRoles.some((r) => required.includes(r.role)) ? 'enroll' : 'not-required';
}

/** A 6-digit code (spaces allowed) or a recovery code ("K7QF-M2XA-9TZR", case and dashes free). */
export function codeKind(input: string): 'totp' | 'recovery' | null {
  const s = input.replace(/\s/g, '');
  if (/^\d{6}$/.test(s)) return 'totp';
  if (/^[A-Za-z2-7]{4}-?[A-Za-z2-7]{4}-?[A-Za-z2-7]{4}$/.test(s)) return 'recovery';
  return null;
}

export const isLocked = (lockedUntil: Date | null, now: Date) =>
  lockedUntil !== null && lockedUntil > now;
