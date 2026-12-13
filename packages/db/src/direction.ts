// The Direction account (decision D9). Owner: M1.
//
// - It is set ONCE, from SEED_DIRECTOR_EMAIL, the first time the database is seeded.
// - Its holder receives a single-use invitation link (by email when SMTP is configured,
//   otherwise printed once on the operator's console) and chooses their own password.
// - It never changes by itself: re-seeding with another email only prints a warning.
// - Changing the holder is a deliberate, audited intervention: `pnpm direction transfer`.
// - The app itself can never grant, revoke or narrow the DIRECTION role (see docs/security).
import nodemailer from 'nodemailer';
import type { PrismaClient } from '@prisma/client';
import { TOKEN_TTL_HOURS, generateToken, hashToken, smtpTransportOptions } from '@timelab/security';

export async function currentDirection(prisma: PrismaClient) {
  return prisma.user.findFirst({
    where: { roles: { some: { role: 'DIRECTION', status: 'GRANTED' } } },
    orderBy: { createdAt: 'asc' },
  });
}

/** Creates a fresh invitation (previous unused ones are cancelled) and delivers it. */
export async function issueDirectionInvite(prisma: PrismaClient, userId: string): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const token = generateToken();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS.INVITE * 3600 * 1000);
  await prisma.$transaction([
    prisma.emailToken.updateMany({
      where: { userId, purpose: 'INVITE', usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.emailToken.create({
      data: { userId, purpose: 'INVITE', tokenHash: hashToken(token), expiresAt },
    }),
    prisma.auditLog.create({
      data: {
        actorId: null,
        action: 'direction.invite',
        entity: 'User',
        entityId: userId,
        after: { expiresAt },
      },
    }),
  ]);

  const link = `${process.env.APP_URL ?? 'http://localhost:3000'}/set-password?token=${token}`;
  const delivered = await sendInvite(user.email, link, expiresAt).catch(() => false);
  if (delivered) {
    console.log(
      `Direction invitation emailed to ${user.email} (valid ${TOKEN_TTL_HOURS.INVITE} h).`,
    );
  } else {
    console.log(
      `\nEmail is not configured or failed. Give this one-time link to ${user.email} in person:`,
    );
    console.log(`  ${link}`);
    console.log(
      `It works once and expires ${expiresAt.toISOString()}. It is not stored anywhere.\n`,
    );
  }
}

async function sendInvite(to: string, link: string, expiresAt: Date): Promise<boolean> {
  if (!process.env.SMTP_HOST) return false;
  const transport = nodemailer.createTransport(smtpTransportOptions());
  await transport.sendMail({
    from: process.env.MAIL_FROM ?? 'TimeLAB <no-reply@example.test>',
    to,
    subject: 'TimeLAB · Votre compte Direction / Your Direction account',
    text: [
      'Un compte Direction TimeLAB a été créé pour vous. Choisissez votre mot de passe :',
      'A TimeLAB Direction account was created for you. Choose your password:',
      '',
      link,
      '',
      `Ce lien est à usage unique et expire le / This single-use link expires on ${expiresAt.toISOString()}.`,
    ].join('\n'),
  });
  return true;
}
