// Account rules in one place (D1-M2-01…05, docs/security). Pure: no database, no Next.js.
// Owner: M2.
import type { Role, ScopeType } from '@timelab/contracts';

// ── Sign-in ─────────────────────────────────────────────────────────
export const MAX_FAILED_LOGINS = 5; // per account, then locked
export const LOCKOUT_MS = 15 * 60_000;
// Per IP we count failures only, and allow more than per account: the whole school may sign in
// from one address (NAT), and the per-account lock already stops guessing one password.
export const IP_FAILURE_LIMIT = 30;
export const IP_FAILURE_WINDOW_MS = 15 * 60_000;

// ── Sign-up ─────────────────────────────────────────────────────────
export const SIGNUP_LIMIT = 5; // per IP and per email
export const SIGNUP_WINDOW_MS = 60 * 60_000;

// ── Sessions ────────────────────────────────────────────────────────
/** Roles that make a session short-lived (and, from D2-M1-01, require a second factor). */
export const PRIVILEGED_ROLES: readonly Role[] = [
  'DIRECTION',
  'ADMIN_ACTING',
  'SCOLARITE',
  'COORDINATOR',
];
export const SESSION_LIFETIME = {
  privileged: { idleMs: 30 * 60_000, absoluteMs: 8 * 3_600_000 },
  standard: { idleMs: 8 * 3_600_000, absoluteMs: 7 * 24 * 3_600_000 },
} as const;
/** Slide the idle deadline at most this often, to avoid a write on every request. */
export const SESSION_SLIDE_EVERY_MS = 60_000;

export const isPrivileged = (roles: readonly { role: Role }[]) =>
  roles.some((r) => PRIVILEGED_ROLES.includes(r.role));

// ── Role requests and decisions ─────────────────────────────────────
/** Roles a user may ask for on /sign-up/role (u10). DIRECTION never (D9). */
export const REQUESTABLE_ROLES = [
  'STUDENT',
  'PROFESSOR',
  'COORDINATOR',
  'SCOLARITE',
  'ADMIN_VIEWER',
  'ADMIN_ACTING',
] as const satisfies readonly Role[];
export type RequestableRole = (typeof REQUESTABLE_ROLES)[number];

export const isRequestable = (role: Role): role is RequestableRole =>
  (REQUESTABLE_ROLES as readonly Role[]).includes(role);

/**
 * Who may decide a request, per requested role. Students and professors: scolarité, the acting
 * administrator or Direction. Every staff role: Direction only (D3-M2-03 later adds a second
 * approver). DIRECTION is not here: it is never granted from the app (D9).
 */
export const DECIDERS: Record<RequestableRole, readonly Role[]> = {
  STUDENT: ['DIRECTION', 'ADMIN_ACTING', 'SCOLARITE'],
  PROFESSOR: ['DIRECTION', 'ADMIN_ACTING', 'SCOLARITE'],
  COORDINATOR: ['DIRECTION'],
  SCOLARITE: ['DIRECTION'],
  ADMIN_VIEWER: ['DIRECTION'],
  ADMIN_ACTING: ['DIRECTION'],
};

/** Every role that sees the review queue. */
export const REVIEWER_ROLES: readonly Role[] = ['DIRECTION', 'ADMIN_ACTING', 'SCOLARITE'];

/** The roles a reviewer holding `roles` may decide. */
export function decidableRoles(roles: readonly { role: Role }[]): RequestableRole[] {
  return REQUESTABLE_ROLES.filter((target) => roles.some((r) => DECIDERS[target].includes(r.role)));
}

/**
 * The scope a role may be requested or granted with: students a filière, year, class or group;
 * coordinators a filière; everyone else the whole school. Returns null when the shape is wrong.
 */
export function scopeShapeFor(
  role: Role,
  scopeType: ScopeType,
  scopeId: string | null | undefined,
): { scopeType: ScopeType; scopeId: string | null } | null {
  const id = scopeId?.trim() || null;
  if (role === 'STUDENT') {
    if (!id || scopeType === 'SCHOOL') return null;
    return { scopeType, scopeId: id };
  }
  if (role === 'COORDINATOR') {
    if (!id || scopeType !== 'FILIERE') return null;
    return { scopeType, scopeId: id };
  }
  return { scopeType: 'SCHOOL', scopeId: null };
}
