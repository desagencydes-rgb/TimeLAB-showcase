// Database tests for the parts of accounts whose safety depends on SQL, not on code:
// atomic counters, conditional updates and unique indexes. They run against the real Postgres
// (CI's service, or your local one with DATABASE_URL set) and clean up after themselves.
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '@timelab/db';
import { generateToken, hashPassword, hashToken } from '@timelab/security';
import type { CurrentUser } from '@timelab/contracts';
import { authenticate } from './auth-core';
import { signInDeps } from './auth';
import { decisionDeps } from './decisions';
import { processAccountDecision } from './decisions-core';
import { MAX_FAILED_LOGINS } from './policy';
import { setPassword } from './set-password';

const run = randomUUID().slice(0, 8);
const created: string[] = [];
const PASSWORD = 'orange tram under the bridge';

async function user(name: string, status: 'PENDING' | 'ACTIVE' = 'ACTIVE') {
  const u = await prisma.user.create({
    data: {
      name: `Test ${name}`,
      email: `${name}-${run}@db-test.example`,
      status,
      passwordHash: await hashPassword(PASSWORD),
    },
  });
  created.push(u.id);
  return u;
}

async function reviewer(role: 'DIRECTION' | 'SCOLARITE'): Promise<CurrentUser> {
  const u = await user(`rev-${role.toLowerCase()}`);
  // DIRECTION is unique in the database; the test reviewer acts as Direction without the row.
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    locale: 'fr',
    status: 'ACTIVE',
    roles: [{ role, scopeType: 'SCHOOL', scopeId: null }],
  };
}

afterAll(async () => {
  if (!process.env.DATABASE_URL) return;
  await prisma.auditLog.deleteMany({
    where: { OR: [{ actorId: { in: created } }, { entityId: { in: created } }] },
  });
  await prisma.accountDecision.deleteMany({ where: { adminId: { in: created } } });
  await prisma.user.deleteMany({ where: { id: { in: created } } });
  await prisma.rateLimit.deleteMany({ where: { key: { contains: run } } });
  await prisma.$disconnect();
});

describe.skipIf(!process.env.DATABASE_URL)('accounts against the database', () => {
  it('20 parallel wrong passwords: exactly 5 are checked and the account locks', async () => {
    const u = await user('lockout');
    const deps = signInDeps(`ip-${run}`);
    let realChecks = 0;
    const verify = deps.verifyPassword;
    deps.verifyPassword = async (hash, plain) => {
      if (hash) realChecks++;
      return verify(hash, plain);
    };
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        authenticate({ email: u.email, password: 'wrong password here' }, deps),
      ),
    );
    expect(results.every((r) => !r.ok)).toBe(true);
    expect(realChecks).toBe(MAX_FAILED_LOGINS);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.lockedUntil).not.toBeNull();
    // Locked: the right password is refused too.
    expect(await authenticate({ email: u.email, password: PASSWORD }, deps)).toMatchObject({
      ok: false,
    });
  });

  it('the right password signs in and resets the counter', async () => {
    const u = await user('signin');
    const deps = signInDeps(`ip2-${run}`);
    await authenticate({ email: u.email, password: 'wrong password here' }, deps);
    expect(await authenticate({ email: u.email, password: PASSWORD }, deps)).toMatchObject({
      ok: true,
    });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).failedLogins).toBe(0);
  });

  it('two reviewers approving at the same moment: exactly one decision', async () => {
    const applicant = await user('applicant', 'PENDING');
    const req = await prisma.roleAssignment.create({
      data: { userId: applicant.id, role: 'PROFESSOR', scopeType: 'SCHOOL', status: 'REQUESTED' },
    });
    await prisma.session.create({
      data: {
        userId: applicant.id,
        sessionToken: hashToken(generateToken()),
        expires: new Date(Date.now() + 3_600_000),
      },
    });
    const [a, b] = [await reviewer('SCOLARITE'), await reviewer('DIRECTION')];
    const input = { assignmentId: req.id, decision: 'APPROVE', identityChecked: true };
    const results = await Promise.all([
      processAccountDecision(a, input, decisionDeps),
      processAccountDecision(b, input, decisionDeps),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await prisma.accountDecision.count({ where: { assignmentId: req.id } })).toBe(1);
    const after = await prisma.user.findUniqueOrThrow({
      where: { id: applicant.id },
      include: { sessions: true },
    });
    expect(after.status).toBe('ACTIVE');
    expect(after.sessions).toHaveLength(0); // rights changed: sessions closed
  });

  it('one open role request per user', async () => {
    const u = await user('one-request', 'PENDING');
    await prisma.roleAssignment.create({
      data: { userId: u.id, role: 'STUDENT', scopeType: 'SCHOOL', status: 'REQUESTED' },
    });
    await expect(
      prisma.roleAssignment.create({
        data: { userId: u.id, role: 'PROFESSOR', scopeType: 'SCHOOL', status: 'REQUESTED' },
      }),
    ).rejects.toThrow();
  });

  it('a second active Direction is refused by the database (D9)', async () => {
    const u = await user('second-direction');
    await expect(
      prisma.roleAssignment.create({
        data: { userId: u.id, role: 'DIRECTION', scopeType: 'SCHOOL', status: 'GRANTED' },
      }),
    ).rejects.toThrow();
  });

  it('a set-password link works once, even when submitted twice at the same time', async () => {
    const u = await user('invite');
    const token = generateToken();
    await prisma.emailToken.create({
      data: {
        userId: u.id,
        purpose: 'INVITE',
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    await prisma.session.create({
      data: {
        userId: u.id,
        sessionToken: hashToken(generateToken()),
        expires: new Date(Date.now() + 3_600_000),
      },
    });
    const input = {
      token,
      password: 'a brand new sentence for me',
      passwordConfirm: 'a brand new sentence for me',
    };
    const results = await Promise.all([setPassword(input), setPassword(input)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await setPassword(input)).toEqual({ ok: false, error: 'INVALID_TOKEN' });
    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0);
  });
});
