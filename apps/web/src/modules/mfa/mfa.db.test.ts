// Database tests for two-factor sign-in (D2-M1-01): the safety of these depends on SQL
// (conditional updates), so they run against the real Postgres and clean up after themselves.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@timelab/db';
import { hashPassword, totp } from '@timelab/security';
import { authenticate } from '@/modules/accounts/auth-core';
import { signInDeps } from '@/modules/accounts/auth';
import { MFA_MAX_FAILURES } from './core';
import { checkCode, confirmEnrolment, enrolmentSecret, secondFactorStatus } from './index';

const run = randomUUID().slice(0, 8);
const created: string[] = [];
const PASSWORD = 'violet kettle beside the window';
const T0 = Date.parse('2026-12-11T10:00:00Z');
const at = (steps: number) => new Date(T0 + steps * 30_000);

async function staff(name: string) {
  const u = await prisma.user.create({
    data: {
      name: `Test ${name}`,
      email: `${name}-${run}@db-test.example`,
      status: 'ACTIVE',
      passwordHash: await hashPassword(PASSWORD),
      roles: { create: { role: 'SCOLARITE', scopeType: 'SCHOOL', status: 'GRANTED' } },
    },
  });
  created.push(u.id);
  return u;
}

/** A user with the factor on; returns the plain secret. */
async function enrolled(name: string) {
  const u = await staff(name);
  const e = (await enrolmentSecret(u.id))!;
  const r = await confirmEnrolment(u.id, totp(e.secret, Date.now()), null);
  if (!r.ok) throw new Error(`enrolment failed: ${r.error}`);
  return { user: u, secret: e.secret, recoveryCodes: r.recoveryCodes };
}

const db = !!process.env.DATABASE_URL;

beforeAll(() => {
  // Tests need a key; CI and .env provide one. Never a real one here.
  process.env.MFA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
});

afterAll(async () => {
  if (!db) return;
  await prisma.auditLog.deleteMany({
    where: { OR: [{ actorId: { in: created } }, { entityId: { in: created } }] },
  });
  await prisma.user.deleteMany({ where: { id: { in: created } } });
  await prisma.$disconnect();
});

describe.skipIf(!db)('two-factor against the database (D2-M1-01)', () => {
  it('MFADB-01 a privileged password opens no session: the code step comes first', async () => {
    const u = await staff('signin');
    const result = await authenticate({ email: u.email, password: PASSWORD }, signInDeps(run));
    expect(result).toMatchObject({ ok: true, secondFactor: 'enroll' });
    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0);
  });

  it('MFADB-02 enrolment: secret encrypted, stable until confirmed, then 10 recovery codes', async () => {
    const u = await staff('enrol');
    const a = (await enrolmentSecret(u.id))!;
    const b = (await enrolmentSecret(u.id))!;
    expect(b.secret).toBe(a.secret);
    expect(a.qrSvg).toContain('<svg');
    const row = await prisma.twoFactor.findUniqueOrThrow({ where: { userId: u.id } });
    expect(row.secret).not.toContain(a.secret);

    expect(await confirmEnrolment(u.id, '000000', null)).toMatchObject({ ok: false });
    const ok = await confirmEnrolment(u.id, totp(a.secret, Date.now()), null);
    expect(ok.ok && ok.recoveryCodes).toHaveLength(10);
    expect(await secondFactorStatus(u.id)).toBe('verify');
    expect(await enrolmentSecret(u.id)).toBeNull();
    const stored = await prisma.twoFactor.findUniqueOrThrow({ where: { userId: u.id } });
    // Hashes only.
    if (ok.ok) for (const c of ok.recoveryCodes) expect(stored.recoveryCodes).not.toContain(c);
  });

  it('MFADB-03 a code is accepted once, even by two requests at the same moment', async () => {
    const { user, secret } = await enrolled('replay');
    const now = at(10_000_000);
    const code = totp(secret, now.getTime());
    const both = await Promise.all([
      checkCode(user.id, code, { ip: null }, now),
      checkCode(user.id, code, { ip: null }, now),
    ]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(await checkCode(user.id, code, { ip: null }, now)).toEqual({
      ok: false,
      error: 'INVALID_CODE',
    });
    // The next step's code still works.
    const next = at(10_000_001);
    expect(await checkCode(user.id, totp(secret, next.getTime()), { ip: null }, next)).toEqual({
      ok: true,
      via: 'totp',
    });
  });

  it('MFADB-04 five wrong codes lock the factor for 15 minutes, right code included', async () => {
    const { user, secret } = await enrolled('lock');
    const now = at(20_000_000);
    for (let i = 1; i < MFA_MAX_FAILURES; i++) {
      expect(await checkCode(user.id, '000000', { ip: null }, now)).toMatchObject({
        error: 'INVALID_CODE',
      });
    }
    expect(await checkCode(user.id, '000000', { ip: null }, now)).toMatchObject({
      error: 'LOCKED',
    });
    const right = totp(secret, now.getTime());
    expect(await checkCode(user.id, right, { ip: null }, now)).toMatchObject({ error: 'LOCKED' });
    const later = new Date(now.getTime() + 15 * 60_000 + 1000);
    expect(await checkCode(user.id, totp(secret, later.getTime()), { ip: null }, later)).toEqual({
      ok: true,
      via: 'totp',
    });
    const actions = await prisma.auditLog.findMany({
      where: { entityId: user.id, action: { startsWith: 'mfa.' } },
      select: { action: true },
    });
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['mfa.enrolled', 'mfa.code_refused', 'mfa.locked']),
    );
  });

  it('MFADB-05 a recovery code works once, even in parallel; the others stay', async () => {
    const { user, recoveryCodes } = await enrolled('recovery');
    const code = recoveryCodes[0]!.toLowerCase().replace(/-/g, '');
    const both = await Promise.all([
      checkCode(user.id, code, { ip: null }),
      checkCode(user.id, code, { ip: null }),
    ]);
    expect(both.filter((r) => r.ok)).toEqual([{ ok: true, via: 'recovery' }]);
    expect(await checkCode(user.id, recoveryCodes[0]!, { ip: null })).toMatchObject({
      ok: false,
    });
    expect(await checkCode(user.id, recoveryCodes[1]!, { ip: null })).toEqual({
      ok: true,
      via: 'recovery',
    });
    const row = await prisma.twoFactor.findUniqueOrThrow({ where: { userId: user.id } });
    expect(row.recoveryCodes).toHaveLength(8);
  });
});
