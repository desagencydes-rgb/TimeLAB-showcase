// Sign-in, sessions and sign-out against the database (D1-M2-01). Owner: M2.
// The rules live in auth-core.ts and session-core.ts; this file only wires them to Prisma
// and to the session cookie.
import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { prisma } from '@timelab/db';
import type { CurrentUser } from '@timelab/contracts';
import {
  generateToken,
  hashPassword,
  hashToken,
  needsRehash,
  verifyPassword,
} from '@timelab/security';
import { SESSION_COOKIE, secureCookie } from '@/lib/cookies';
import { audit } from '@/modules/audit';
import { secondFactorStatus } from '@/modules/mfa';
import { startChallenge } from '@/modules/mfa/challenge';
import { authenticate, type AuthDeps, type AuthResult } from './auth-core';
import { IP_FAILURE_WINDOW_MS } from './policy';
import { dbRateLimit, rateKey } from './rate-limit';
import { checkSession, lifetimeFor, nextExpiry } from './session-core';

const grantedRoles = {
  where: { status: 'GRANTED' as const },
  select: { role: true, scopeType: true, scopeId: true },
};

/** The database side of sign-in (exported for the database tests). */
export function signInDeps(ip: string): AuthDeps {
  const ipKey = rateKey('signin-fail:ip', ip);
  return {
    findUserByEmail: (e) =>
      prisma.user.findUnique({
        where: { email: e },
        select: { id: true, passwordHash: true, status: true },
      }),
    reserveAttempt: async (userId, now) => {
      const rows = await prisma.$queryRaw<{ attempt: number; lockedUntil: Date | null }[]>`
          UPDATE "User" SET
            "failedLogins" = CASE WHEN "lockedUntil" IS NOT NULL AND "lockedUntil" <= ${now}
                                  THEN 1 ELSE "failedLogins" + 1 END,
            "lockedUntil"  = CASE WHEN "lockedUntil" IS NOT NULL AND "lockedUntil" <= ${now}
                                  THEN NULL ELSE "lockedUntil" END
          WHERE "id" = ${userId}
          RETURNING "failedLogins" AS "attempt", "lockedUntil"`;
      const row = rows[0];
      return { attempt: Number(row?.attempt ?? 1), lockedUntil: row?.lockedUntil ?? null };
    },
    lockAccount: async (userId, until) => {
      await prisma.user.update({ where: { id: userId }, data: { lockedUntil: until } });
    },
    clearAttempts: async (userId, now) => {
      const { count } = await prisma.user.updateMany({
        where: { id: userId, OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
        data: { failedLogins: 0, lockedUntil: null },
      });
      return count === 1;
    },
    ipFailures: {
      peek: (now) => dbRateLimit.peek(ipKey, now),
      hit: (now) => dbRateLimit.hit(ipKey, IP_FAILURE_WINDOW_MS, now),
    },
    verifyPassword,
    needsRehash,
    rehash: async (userId, plain) => {
      try {
        await prisma.user.update({
          where: { id: userId },
          data: { passwordHash: await hashPassword(plain) },
        });
      } catch {
        // A password set before the current length policy cannot be re-hashed; it keeps
        // working until the user changes it.
      }
    },
    secondFactorStatus,
    audit,
  };
}

export async function signInWithPassword(
  email: string,
  password: string,
  ip: string,
): Promise<AuthResult> {
  const result = await authenticate({ email, password }, signInDeps(ip));
  if (!result.ok) return result;
  // A second factor is needed: the password opens only the code step, not a session.
  if (result.secondFactor === 'not-required') await startSession(result.userId);
  else await startChallenge(result.userId);
  return result;
}

/**
 * Opens a new session for the user and sets the cookie. Any session the browser already had is
 * closed first, so a session ID never survives a sign-in (no fixation).
 */
export async function startSession(userId: string): Promise<void> {
  const jar = await cookies();
  const previous = jar.get(SESSION_COOKIE)?.value;
  if (previous) await prisma.session.deleteMany({ where: { sessionToken: hashToken(previous) } });

  const roles = await prisma.roleAssignment.findMany({
    where: { userId, status: 'GRANTED' },
    select: { role: true },
  });
  const now = new Date();
  const token = generateToken();
  await prisma.session.create({
    data: {
      sessionToken: hashToken(token),
      userId,
      createdAt: now,
      expires: nextExpiry(now, roles, now),
    },
  });
  jar.set(SESSION_COOKIE, token, {
    ...secureCookie,
    expires: new Date(now.getTime() + lifetimeFor(roles).absoluteMs),
  });
}

/** The user of the current request's session, or null. Cached for the request. */
export const getSessionUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const sessionToken = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { sessionToken },
    select: {
      expires: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          locale: true,
          status: true,
          roles: grantedRoles,
        },
      },
    },
  });
  if (!session) return null;

  const now = new Date();
  const { user } = session;
  const state = checkSession(session, user.roles, now);
  if (state === 'expired' || user.status === 'REJECTED' || user.status === 'SUSPENDED') {
    await prisma.session.deleteMany({ where: { sessionToken } });
    return null;
  }
  if (state === 'slide') {
    await prisma.session.updateMany({
      where: { sessionToken },
      data: { expires: nextExpiry(session.createdAt, user.roles, now) },
    });
  }
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    locale: user.locale === 'en' ? 'en' : 'fr',
    status: user.status,
    roles: user.roles,
  };
});

/** Closes this browser's session on the server and removes the cookie. */
export async function endCurrentSession(actorId: string | null): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { sessionToken: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
  if (actorId)
    await audit({ actorId, action: 'account.sign_out', entity: 'User', entityId: actorId });
}
