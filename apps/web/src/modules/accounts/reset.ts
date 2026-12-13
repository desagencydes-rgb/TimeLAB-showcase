import 'server-only';
import { prisma } from '@timelab/db';
import { TOKEN_TTL_HOURS, generateToken, hashToken } from '@timelab/security';
import { audit } from '@/modules/audit';
import { appUrl, deliverMail } from '@/modules/notify/mail';
import { dbRateLimit, rateKey } from './rate-limit';
import { RESET_WINDOW_MS, requestPasswordReset, type ResetRequestResult } from './reset-core';

export function requestReset(email: unknown, ip: string): Promise<ResetRequestResult> {
  return requestPasswordReset(email, {
    hitIp: () => dbRateLimit.hit(rateKey('reset:ip', ip), RESET_WINDOW_MS, new Date()),
    hitEmail: (e) => dbRateLimit.hit(rateKey('reset:email', e), RESET_WINDOW_MS, new Date()),
    findAccount: (email) =>
      prisma.user.findFirst({
        where: { email, status: { in: ['ACTIVE', 'PENDING'] }, passwordHash: { not: null } },
        select: { id: true, email: true, name: true, locale: true },
      }),
    issueToken: async (userId, now) => {
      const token = generateToken();
      await prisma.$transaction([
        prisma.emailToken.updateMany({
          where: { userId, purpose: 'RESET', usedAt: null },
          data: { usedAt: now },
        }),
        prisma.emailToken.create({
          data: {
            userId,
            purpose: 'RESET',
            tokenHash: hashToken(token),
            expiresAt: new Date(now.getTime() + TOKEN_TTL_HOURS.RESET * 3_600_000),
          },
        }),
      ]);
      return token;
    },
    send: (account, token) =>
      deliverMail(
        account.email,
        'password-reset',
        { name: account.name, link: `${appUrl()}/set-password?token=${token}` },
        account.locale,
      ),
    audit,
    later: (work) => {
      void work().catch((e: Error) => console.error(`[reset] ${e.message.slice(0, 120)}`));
    },
    now: () => new Date(),
  });
}
