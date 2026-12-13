import { describe, expect, it, vi } from 'vitest';
import { hashPassword, needsRehash, verifyPassword } from '@timelab/security';
import { authenticate, SignInSchema, type AuthDeps, type AuthUserRecord } from './auth-core';
import { IP_FAILURE_LIMIT, LOCKOUT_MS, MAX_FAILED_LOGINS } from './policy';
import { checkSession, nextExpiry } from './session-core';

const NOW = new Date('2026-12-09T09:00:00Z');
const PASSWORD = 'orange tram under the bridge';

/** An in-memory account store that behaves like the SQL in auth.ts (atomic counters). */
async function setup(user: Partial<AuthUserRecord> | null = {}) {
  const passwordHash = await hashPassword(PASSWORD);
  const record: (AuthUserRecord & { failed: number; lockedUntil: Date | null }) | null = user
    ? { id: 'u1', passwordHash, status: 'ACTIVE', failed: 0, lockedUntil: null, ...user }
    : null;
  let ipFailures = 0;
  const audit = vi.fn(async () => {});
  const rehash = vi.fn(async () => {});
  const deps: AuthDeps = {
    findUserByEmail: async (email) => (email === 'salma@example.test' ? record : null),
    reserveAttempt: async (_id, now) => {
      const r = record!;
      if (r.lockedUntil && r.lockedUntil <= now) {
        r.failed = 1;
        r.lockedUntil = null;
      } else r.failed += 1;
      return { attempt: r.failed, lockedUntil: r.lockedUntil };
    },
    lockAccount: async (_id, until) => {
      record!.lockedUntil = until;
    },
    clearAttempts: async (_id, now) => {
      const r = record!;
      if (r.lockedUntil && r.lockedUntil > now) return false;
      r.failed = 0;
      r.lockedUntil = null;
      return true;
    },
    ipFailures: { peek: async () => ipFailures, hit: async () => ++ipFailures },
    verifyPassword,
    needsRehash,
    rehash,
    secondFactorStatus: async () => 'not-required',
    audit,
    now: () => NOW,
  };
  return { deps, record, audit, rehash, ipCount: () => ipFailures };
}

const signIn = (deps: AuthDeps, email = 'salma@example.test', password = PASSWORD) =>
  authenticate({ email, password }, deps);

describe('sign-in', () => {
  it('normalises the email and refuses garbage', () => {
    expect(SignInSchema.parse({ email: '  Salma@Example.TEST ', password: 'x' }).email).toBe(
      'salma@example.test',
    );
    expect(SignInSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
  });

  it('signs in with the right password and resets the counter', async () => {
    const { deps, record } = await setup({ failed: 3 } as never);
    expect(await signIn(deps)).toEqual({
      ok: true,
      userId: 'u1',
      status: 'ACTIVE',
      secondFactor: 'not-required',
    });
    expect(record!.failed).toBe(0);
  });

  it('gives the same answer for an unknown email and a wrong password', async () => {
    const a = await setup();
    const b = await setup();
    const unknown = await signIn(a.deps, 'nobody@example.test');
    const wrong = await signIn(b.deps, 'salma@example.test', 'wrong password here');
    expect(unknown).toEqual({ ok: false, error: 'INVALID_CREDENTIALS' });
    expect(wrong).toEqual(unknown);
  });

  it('spends a full Argon2id check for an unknown email (no timing leak)', async () => {
    const { deps } = await setup();
    const spy = vi.fn(verifyPassword);
    deps.verifyPassword = spy;
    await signIn(deps, 'nobody@example.test');
    expect(spy).toHaveBeenCalledWith(null, PASSWORD);
  });

  it(`locks the account after ${MAX_FAILED_LOGINS} failures, and the right password then fails the same way`, async () => {
    const { deps, record } = await setup();
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) {
      expect(await signIn(deps, undefined, 'wrong password here')).toMatchObject({
        error: 'INVALID_CREDENTIALS',
      });
    }
    expect(record!.lockedUntil).toEqual(new Date(NOW.getTime() + LOCKOUT_MS));
    // Locked: even the right password gets the generic answer, so a lock reveals nothing.
    expect(await signIn(deps)).toEqual({ ok: false, error: 'INVALID_CREDENTIALS' });
  });

  it('cannot be bypassed with parallel guesses: only 5 passwords are ever checked', async () => {
    const { deps } = await setup();
    const spy = vi.fn(verifyPassword);
    deps.verifyPassword = spy;
    await Promise.all(
      Array.from({ length: 20 }, () => signIn(deps, undefined, 'wrong password here')),
    );
    const realChecks = spy.mock.calls.filter(([hash]) => hash !== null).length;
    expect(realChecks).toBe(MAX_FAILED_LOGINS);
  });

  it('unlocks after 15 minutes', async () => {
    const { deps, record } = await setup();
    record!.failed = MAX_FAILED_LOGINS;
    record!.lockedUntil = new Date(NOW.getTime() - 1);
    expect(await signIn(deps)).toMatchObject({ ok: true });
  });

  it('refuses before hashing once an IP has too many failures', async () => {
    const { deps } = await setup();
    deps.ipFailures.peek = async () => IP_FAILURE_LIMIT;
    const spy = vi.fn(verifyPassword);
    deps.verifyPassword = spy;
    expect(await signIn(deps)).toEqual({ ok: false, error: 'TOO_MANY_ATTEMPTS' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('counts IP failures for unknown emails too', async () => {
    const { deps, ipCount } = await setup();
    await signIn(deps, 'nobody@example.test');
    expect(ipCount()).toBe(1);
  });

  it('tells a disabled account apart only to someone with the right password', async () => {
    const { deps } = await setup({ status: 'SUSPENDED' });
    expect(await signIn(deps, undefined, 'wrong password here')).toMatchObject({
      error: 'INVALID_CREDENTIALS',
    });
    expect(await signIn(deps)).toEqual({ ok: false, error: 'ACCOUNT_DISABLED' });
  });

  it('hands over to the code step when a second factor is needed (D2-M1-01)', async () => {
    for (const step of ['verify', 'enroll'] as const) {
      const { deps, audit } = await setup();
      deps.secondFactorStatus = async () => step;
      expect(await signIn(deps)).toEqual({
        ok: true,
        userId: 'u1',
        status: 'ACTIVE',
        secondFactor: step,
      });
      // The password alone is not a sign-in: no account.sign_in entry yet.
      const calls = audit.mock.calls as unknown as [{ action: string }][];
      const actions = calls.map((c) => c[0].action);
      expect(actions).toContain('account.second_factor_required');
      expect(actions).not.toContain('account.sign_in');
    }
  });

  it('re-hashes an outdated hash', async () => {
    const { deps, rehash, record } = await setup();
    record!.passwordHash = record!.passwordHash!.replace('m=19456', 'm=4096');
    deps.verifyPassword = async () => true;
    await signIn(deps);
    expect(rehash).toHaveBeenCalledWith('u1', PASSWORD);
  });
});

describe('session lifetimes', () => {
  const t0 = new Date('2026-12-09T08:00:00Z');
  const at = (min: number) => new Date(t0.getTime() + min * 60_000);
  const admin = [{ role: 'SCOLARITE' as const }];
  const student = [{ role: 'STUDENT' as const }];

  it('privileged roles: 30 min idle, 8 h absolute', () => {
    const s = { createdAt: t0, expires: nextExpiry(t0, admin, t0) };
    expect(s.expires).toEqual(at(30));
    expect(checkSession(s, admin, at(29))).not.toBe('expired');
    expect(checkSession(s, admin, at(30))).toBe('expired');
    const late = { createdAt: t0, expires: at(8 * 60 + 10) };
    expect(checkSession(late, admin, at(8 * 60))).toBe('expired');
  });

  it('others: 8 h idle, 7 days absolute', () => {
    const s = { createdAt: t0, expires: nextExpiry(t0, student, t0) };
    expect(s.expires).toEqual(at(8 * 60));
    expect(checkSession(s, student, at(60))).toBe('slide');
    expect(
      checkSession({ createdAt: t0, expires: at(7 * 24 * 60 + 60) }, student, at(7 * 24 * 60)),
    ).toBe('expired');
    expect(nextExpiry(t0, student, at(7 * 24 * 60 - 60))).toEqual(at(7 * 24 * 60));
  });

  it('a student session becomes short as soon as the user gets a privileged role', () => {
    const s = { createdAt: t0, expires: nextExpiry(t0, student, t0) }; // 8 h idle
    expect(checkSession(s, admin, at(1))).toBe('slide'); // pulled back to 30 min
    expect(nextExpiry(t0, admin, at(1))).toEqual(at(31));
  });
});
