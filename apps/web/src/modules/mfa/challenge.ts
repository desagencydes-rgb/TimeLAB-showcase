// The step between a correct password and the second factor (D2-M1-01). Owner: M1.
// A random cookie names a short-lived, single-use challenge; only its SHA-256 is stored. It
// opens nothing but the code step: getSessionUser and every guard ignore it.
import 'server-only';
import { cookies } from 'next/headers';
import { prisma } from '@timelab/db';
import { generateToken, hashToken } from '@timelab/security';
import { secureCookie } from '@/lib/cookies';
import { CHALLENGE_MAX_ATTEMPTS, CHALLENGE_TTL_MS } from './core';

export const MFA_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-tl_mfa' : 'tl_mfa';

/**
 * Starts the code step for the user. Other pending challenges of theirs stay (signing in on two
 * devices at once is normal); wrong codes still count against the account's lock.
 */
export async function startChallenge(userId: string): Promise<void> {
  const now = new Date();
  const token = generateToken();
  await prisma.$transaction([
    prisma.secondFactorChallenge.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.secondFactorChallenge.create({
      data: {
        tokenHash: hashToken(token),
        userId,
        expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS),
      },
    }),
  ]);
  (await cookies()).set(MFA_COOKIE, token, {
    ...secureCookie,
    maxAge: Math.floor(CHALLENGE_TTL_MS / 1000),
  });
}

/** The challenge of this browser, if still valid. */
export async function readChallenge(): Promise<{
  id: string;
  userId: string;
  passed: boolean;
} | null> {
  const token = (await cookies()).get(MFA_COOKIE)?.value;
  if (!token) return null;
  const ch = await prisma.secondFactorChallenge.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, attempts: true, expiresAt: true, passedAt: true },
  });
  if (!ch || ch.expiresAt <= new Date() || ch.attempts >= CHALLENGE_MAX_ATTEMPTS) return null;
  return { id: ch.id, userId: ch.userId, passed: ch.passedAt !== null };
}

/** Counts a wrong code; past the limit the challenge is gone and the password is asked again. */
export async function failChallenge(id: string): Promise<void> {
  const rows = await prisma.$queryRaw<{ attempts: number }[]>`
    UPDATE "SecondFactorChallenge" SET "attempts" = "attempts" + 1 WHERE "id" = ${id}
    RETURNING "attempts"`;
  if (Number(rows[0]?.attempts ?? CHALLENGE_MAX_ATTEMPTS) >= CHALLENGE_MAX_ATTEMPTS) {
    await prisma.secondFactorChallenge.deleteMany({ where: { id } });
  }
}

/** Records that the code was accepted. False if the challenge is gone or was already passed. */
export async function markPassed(id: string): Promise<boolean> {
  const { count } = await prisma.secondFactorChallenge.updateMany({
    where: { id, passedAt: null, expiresAt: { gt: new Date() } },
    data: { passedAt: new Date() },
  });
  return count === 1;
}

/**
 * Ends a passed challenge so the session can open. Returns false if it was not passed or another
 * request already used it (single use).
 */
export async function consumeChallenge(id: string): Promise<boolean> {
  const { count } = await prisma.secondFactorChallenge.deleteMany({
    where: { id, passedAt: { not: null }, expiresAt: { gt: new Date() } },
  });
  (await cookies()).delete(MFA_COOKIE);
  return count === 1;
}
