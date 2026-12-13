// Email confirmation (D3-M2-01, S-01, FR-05). Owner: M2.
// A new account gets a single-use link, valid 24 h (stored as a SHA-256 hash). Until the address
// is confirmed the account cannot ask for a role. The link only confirms: it does not sign in.
import 'server-only';
import { prisma } from '@timelab/db';
import { TOKEN_TTL_HOURS, generateToken, hashToken } from '@timelab/security';
import { audit } from '@/modules/audit';
import { appUrl, deliverMail } from '@/modules/notify/mail';
import { dbRateLimit, rateKey } from './rate-limit';
import { TokenSchema } from './set-password-core';

export const RESEND_LIMIT = 3; // per account, per hour
const RESEND_WINDOW_MS = 60 * 60_000;

/** Ends earlier unused links, stores a new one and emails it. */
export async function sendConfirmation(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, locale: true, emailVerifiedAt: true },
  });
  if (!user || user.emailVerifiedAt) return false;
  const token = generateToken();
  const now = new Date();
  await prisma.$transaction([
    prisma.emailToken.updateMany({
      where: { userId, purpose: 'CONFIRM', usedAt: null },
      data: { usedAt: now },
    }),
    prisma.emailToken.create({
      data: {
        userId,
        purpose: 'CONFIRM',
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + TOKEN_TTL_HOURS.CONFIRM * 3_600_000),
      },
    }),
  ]);
  return deliverMail(
    user.email,
    'confirm-email',
    { name: user.name, link: `${appUrl()}/confirm-email?token=${token}` },
    user.locale,
  );
}

export async function isEmailConfirmed(userId: string): Promise<boolean> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { emailVerifiedAt: true },
  });
  return !!u?.emailVerifiedAt;
}

async function usableToken(token: unknown) {
  const parsed = TokenSchema.safeParse(token);
  if (!parsed.success) return null;
  return prisma.emailToken.findFirst({
    where: {
      tokenHash: hashToken(parsed.data),
      purpose: 'CONFIRM',
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { id: true, userId: true },
  });
}

/** For the page: whether the link can still be used, without using it. */
export async function isUsableConfirmToken(token: unknown): Promise<boolean> {
  return !!(await usableToken(token));
}

/** Uses the link: the address is confirmed. False when the link is unknown, used or expired. */
export async function confirmEmail(token: unknown): Promise<boolean> {
  const row = await usableToken(token);
  if (!row) return false;
  const now = new Date();
  const done = await prisma.$transaction(async (tx) => {
    const used = await tx.emailToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (used.count !== 1) return false;
    await tx.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: now } });
    return true;
  });
  if (done)
    await audit({
      actorId: row.userId,
      action: 'account.email_confirmed',
      entity: 'User',
      entityId: row.userId,
    });
  return done;
}

/** "Send the link again", from the signed-in pending page: 3 per hour per account. */
export async function resendConfirmation(
  userId: string,
): Promise<'SENT' | 'RATE_LIMITED' | 'ALREADY'> {
  if (await isEmailConfirmed(userId)) return 'ALREADY';
  const n = await dbRateLimit.hit(rateKey('confirm:resend', userId), RESEND_WINDOW_MS, new Date());
  if (n > RESEND_LIMIT) return 'RATE_LIMITED';
  await sendConfirmation(userId);
  return 'SENT';
}
