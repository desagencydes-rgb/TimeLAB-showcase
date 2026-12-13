import 'server-only';
import { Prisma, prisma } from '@timelab/db';
import { checkPasswordPolicy, hashPassword } from '@timelab/security';
import { audit } from '@/modules/audit';
import { sendConfirmation } from './confirm';
import { SIGNUP_WINDOW_MS } from './policy';
import { dbRateLimit, rateKey } from './rate-limit';
import { registerPendingUser, type SignUpResult } from './signup-core';

export function signUpPendingUser(
  raw: Record<string, unknown>,
  context: { ip: string; locale: 'fr' | 'en' },
): Promise<SignUpResult> {
  return registerPendingUser(raw, context.locale, {
    hitIp: () => dbRateLimit.hit(rateKey('signup:ip', context.ip), SIGNUP_WINDOW_MS, new Date()),
    hitEmail: (email) =>
      dbRateLimit.hit(rateKey('signup:email', email), SIGNUP_WINDOW_MS, new Date()),
    checkPolicy: checkPasswordPolicy,
    hashPassword,
    createPendingUser: async (data) => {
      try {
        return await prisma.user.create({
          data: { ...data, status: 'PENDING' },
          select: { id: true },
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null;
        throw e;
      }
    },
    audit,
    sendConfirmation: async (userId) => {
      await sendConfirmation(userId);
    },
    later: (work) => {
      void work().catch((e: Error) => console.error(`[sign-up] ${e.message.slice(0, 120)}`));
    },
  });
}
