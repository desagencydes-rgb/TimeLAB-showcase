import 'server-only';
import { prisma } from '@timelab/db';
import { checkPasswordPolicy, hashPassword, hashToken } from '@timelab/security';
import { audit } from '@/modules/audit';
import {
  SET_PASSWORD_PURPOSES,
  TokenSchema,
  setPasswordWithToken,
  type SetPasswordResult,
  type TokenRecord,
} from './set-password-core';

async function findUsableToken(tokenHash: string, now: Date): Promise<TokenRecord | null> {
  const row = await prisma.emailToken.findFirst({
    where: {
      tokenHash,
      usedAt: null,
      expiresAt: { gt: now },
      purpose: { in: [...SET_PASSWORD_PURPOSES] },
    },
    select: { id: true, purpose: true, user: { select: { id: true, email: true, name: true } } },
  });
  return row as TokenRecord | null;
}

/** For the page: whether the link can still be used, without using it. */
export async function isUsableSetPasswordToken(token: string | undefined): Promise<boolean> {
  const parsed = TokenSchema.safeParse(token);
  return parsed.success && !!(await findUsableToken(hashToken(parsed.data), new Date()));
}

export function setPassword(input: {
  token: unknown;
  password: unknown;
  passwordConfirm: unknown;
}): Promise<SetPasswordResult> {
  return setPasswordWithToken(input, {
    findUsableToken,
    checkPolicy: checkPasswordPolicy,
    hashToken,
    hashPassword,
    consume: (tokenId, userId, passwordHash, now) =>
      prisma.$transaction(async (tx) => {
        const used = await tx.emailToken.updateMany({
          where: { id: tokenId, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
        if (used.count !== 1) return false;
        await tx.user.update({
          where: { id: userId },
          data: { passwordHash, failedLogins: 0, lockedUntil: null, mustChangePassword: false },
        });
        await tx.session.deleteMany({ where: { userId } });
        return true;
      }),
    audit,
  });
}
