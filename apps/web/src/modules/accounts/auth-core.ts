// Sign-in with email and password (D1-M2-01). Pure: every effect goes through `deps`, so the
// rules are unit-tested without a database. Owner: M2.
//
// What an attacker can learn from the answer: nothing. Unknown email, wrong password, locked
// account and a pending lock all give INVALID_CREDENTIALS after a full Argon2id check.
// Only someone who knows the right password learns that the account is disabled.
import { z } from 'zod';
import type { AuditFn, SecondFactorState } from '@timelab/contracts';
import { IP_FAILURE_LIMIT, LOCKOUT_MS, MAX_FAILED_LOGINS } from './policy';

export const SignInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
  password: z.string().min(1).max(1024), // the policy length is checked when it is set, not here
});

export type AuthUserRecord = {
  id: string;
  passwordHash: string | null;
  status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
};

export type AuthResult =
  | {
      ok: true;
      userId: string;
      status: AuthUserRecord['status'];
      /** 'not-required': open the session now. Otherwise the code step comes first. */
      secondFactor: SecondFactorState;
    }
  | { ok: false; error: 'INVALID_CREDENTIALS' | 'TOO_MANY_ATTEMPTS' | 'ACCOUNT_DISABLED' };

export type AuthDeps = {
  findUserByEmail: (email: string) => Promise<AuthUserRecord | null>;
  /**
   * Atomically counts one attempt for the account before the password is checked, and returns
   * the attempt number and any active lock. An expired lock starts a new count at 1.
   * Counting first means parallel guesses cannot all slip in before the lock is written.
   */
  reserveAttempt: (
    userId: string,
    now: Date,
  ) => Promise<{ attempt: number; lockedUntil: Date | null }>;
  lockAccount: (userId: string, until: Date) => Promise<void>;
  /** Clears the count after a correct password; false if the account got locked meanwhile. */
  clearAttempts: (userId: string, now: Date) => Promise<boolean>;
  /** Failures per IP: `peek` before checking, `hit` after a failure. */
  ipFailures: { peek: (now: Date) => Promise<number>; hit: (now: Date) => Promise<number> };
  verifyPassword: (storedHash: string | null, plain: string) => Promise<boolean>;
  needsRehash: (storedHash: string) => boolean;
  rehash: (userId: string, plain: string) => Promise<void>;
  secondFactorStatus: (userId: string) => Promise<SecondFactorState>;
  audit: AuditFn;
  now?: () => Date;
};

export async function authenticate(
  input: { email: string; password: string },
  deps: AuthDeps,
): Promise<AuthResult> {
  const now = deps.now?.() ?? new Date();
  const { email, password } = input;

  // Too many failures from this address: refuse before spending CPU on Argon2id.
  if ((await deps.ipFailures.peek(now)) >= IP_FAILURE_LIMIT) {
    return { ok: false, error: 'TOO_MANY_ATTEMPTS' };
  }

  const user = await deps.findUserByEmail(email);
  const reservation = user ? await deps.reserveAttempt(user.id, now) : null;
  const locked =
    !!reservation &&
    ((reservation.lockedUntil !== null && reservation.lockedUntil > now) ||
      reservation.attempt > MAX_FAILED_LOGINS);

  // Always one full Argon2id check: a dummy one when there is no usable hash or the account
  // is locked, so the time taken never tells which case this is.
  const passwordOk = await deps.verifyPassword(
    user && !locked ? user.passwordHash : null,
    password,
  );

  if (!user || !passwordOk || locked) {
    await deps.ipFailures.hit(now);
    if (user && reservation && !locked && reservation.attempt >= MAX_FAILED_LOGINS) {
      const until = new Date(now.getTime() + LOCKOUT_MS);
      await deps.lockAccount(user.id, until);
      await deps.audit({
        actorId: null,
        action: 'account.locked',
        entity: 'User',
        entityId: user.id,
        after: { lockedUntil: until.toISOString() },
      });
    } else if (user) {
      await deps.audit({
        actorId: null,
        action: locked ? 'account.sign_in_while_locked' : 'account.sign_in_failed',
        entity: 'User',
        entityId: user.id,
        after: { attempt: reservation?.attempt ?? null },
      });
    }
    return { ok: false, error: 'INVALID_CREDENTIALS' };
  }

  // Correct password. Reset the count, unless a parallel attempt locked the account meanwhile.
  if (!(await deps.clearAttempts(user.id, now))) {
    return { ok: false, error: 'INVALID_CREDENTIALS' };
  }

  if (user.status === 'REJECTED' || user.status === 'SUSPENDED') {
    await deps.audit({
      actorId: user.id,
      action: 'account.sign_in_blocked',
      entity: 'User',
      entityId: user.id,
      after: { status: user.status },
    });
    return { ok: false, error: 'ACCOUNT_DISABLED' };
  }

  // Upgrade an old or weaker hash while we have the password in hand.
  if (user.passwordHash && deps.needsRehash(user.passwordHash)) {
    await deps.rehash(user.id, password);
  }

  // Second factor (D2-M1-01). The password alone opens nothing: the caller starts the code step
  // (enrol or verify), and only that step opens the session.
  const secondFactor = await deps.secondFactorStatus(user.id);
  if (secondFactor !== 'not-required') {
    await deps.audit({
      actorId: user.id,
      action: 'account.second_factor_required',
      entity: 'User',
      entityId: user.id,
      after: { step: secondFactor },
    });
    return { ok: true, userId: user.id, status: user.status, secondFactor };
  }

  await deps.audit({
    actorId: user.id,
    action: 'account.sign_in',
    entity: 'User',
    entityId: user.id,
  });
  return { ok: true, userId: user.id, status: user.status, secondFactor };
}
