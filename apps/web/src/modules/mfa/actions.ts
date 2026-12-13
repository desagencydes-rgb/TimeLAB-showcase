'use server';
// Server actions of the two-factor step (D2-M1-01). Owner: M1.
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@timelab/db';
import { clientIp } from '@/lib/client-ip';
import { audit } from '@/modules/audit';
import { startSession } from '@/modules/accounts/auth';
import { DEV_USER_COOKIE, requireUser } from '@/modules/accounts/session';
import { consumeChallenge, failChallenge, markPassed, readChallenge } from './challenge';
import { checkCode, confirmEnrolment, regenerateRecoveryCodes, type CodeResult } from './index';

export type CodeActionState = {
  error?: Extract<CodeResult, { ok: false }>['error'] | 'EXPIRED';
  recoveryCodes?: string[];
};

const code = (formData: FormData) => {
  const v = formData.get('code');
  return typeof v === 'string' ? v.trim().slice(0, 32) : '';
};

/**
 * Opens the session after the code was accepted: the challenge must still be unused and the
 * account still allowed in (it may have been suspended during the code step).
 */
async function finishSignIn(
  challengeId: string,
  userId: string,
  via: string,
): Promise<'PENDING' | 'ACTIVE' | null> {
  if (!(await consumeChallenge(challengeId))) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
  if (!user || (user.status !== 'ACTIVE' && user.status !== 'PENDING')) return null;
  await startSession(userId);
  (await cookies()).delete(DEV_USER_COOKIE);
  await audit({
    actorId: userId,
    action: 'account.sign_in',
    entity: 'User',
    entityId: userId,
    after: { secondFactor: via },
  });
  return user.status;
}

/** Sign-in step for an account whose second factor is on: a 6-digit code or a recovery code. */
export async function verifyCodeAction(
  _prev: CodeActionState,
  formData: FormData,
): Promise<CodeActionState> {
  const ch = await readChallenge();
  if (!ch) return { error: 'EXPIRED' };
  const result = await checkCode(ch.userId, code(formData), { ip: clientIp(await headers()) });
  if (!result.ok) {
    await failChallenge(ch.id);
    return { error: result.error };
  }
  if (!(await markPassed(ch.id))) return { error: 'EXPIRED' };
  const status = await finishSignIn(ch.id, ch.userId, result.via);
  if (!status) return { error: 'EXPIRED' };
  redirect(status === 'PENDING' ? '/pending' : '/');
}

/** Sign-in step for an account that must enrol: confirm the scanned secret with one code. */
export async function enrolAtSignInAction(
  _prev: CodeActionState,
  formData: FormData,
): Promise<CodeActionState> {
  const ch = await readChallenge();
  if (!ch) return { error: 'EXPIRED' };
  const result = await confirmEnrolment(ch.userId, code(formData), clientIp(await headers()));
  if (!result.ok) {
    await failChallenge(ch.id);
    return { error: result.error };
  }
  if (!(await markPassed(ch.id))) return { error: 'EXPIRED' };
  // No cookie changes here: that would re-render the page before the recovery codes show.
  // They are shown once; "continue" (finishSignInAction) then opens the session.
  return { recoveryCodes: result.recoveryCodes };
}

/** "Continue" after the recovery codes: opens the session of a passed challenge. */
export async function finishSignInAction(): Promise<void> {
  const ch = await readChallenge();
  const status = ch?.passed ? await finishSignIn(ch.id, ch.userId, 'enrolment') : null;
  if (!status) redirect('/sign-in?step=expired');
  redirect(status === 'PENDING' ? '/pending' : '/');
}

/** From "My account": turn the second factor on (anyone may, privileged roles must). */
export async function enrolSignedInAction(
  _prev: CodeActionState,
  formData: FormData,
): Promise<CodeActionState> {
  const user = await requireUser({ allowPending: true });
  const result = await confirmEnrolment(user.id, code(formData), clientIp(await headers()));
  return result.ok ? { recoveryCodes: result.recoveryCodes } : { error: result.error };
}

/** From "My account": new recovery codes, with a current code from the app. */
export async function renewRecoveryCodesAction(
  _prev: CodeActionState,
  formData: FormData,
): Promise<CodeActionState> {
  const user = await requireUser({ allowPending: true });
  const result = await regenerateRecoveryCodes(user.id, code(formData), clientIp(await headers()));
  return result.ok ? { recoveryCodes: result.recoveryCodes } : { error: result.error };
}
