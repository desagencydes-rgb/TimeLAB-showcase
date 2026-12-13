'use server';
// Server actions of the accounts module (D1-M2-01…04). Each one validates its input on the
// server; none trusts anything the form says about the user. Owner: M2.
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { clientIp } from '@/lib/client-ip';
import { endCurrentSession, signInWithPassword } from './auth';
import { SignInSchema } from './auth-core';
import { decideAccount } from './decisions';
import type { DecisionError } from './decisions-core';
import { confirmEmail, isEmailConfirmed, resendConfirmation } from './confirm';
import { requestReset } from './reset';
import { submitUserRoleRequest } from './role-request';
import type { RoleRequestFieldErrors } from './role-request-core';
import { DEV_USER_COOKIE, getCurrentUser, requireUser } from './session';
import { setPassword } from './set-password';
import type { SetPasswordResult } from './set-password-core';
import { signUpPendingUser } from './signup';
import type { SignUpFieldErrors } from './signup-core';

export type SignInActionState = {
  error?: 'INVALID_INPUT' | 'INVALID_CREDENTIALS' | 'TOO_MANY_ATTEMPTS' | 'ACCOUNT_DISABLED';
};

export type SignUpActionState = {
  error?: 'VALIDATION_ERROR' | 'RATE_LIMITED';
  fieldErrors?: SignUpFieldErrors;
};

export type RoleRequestActionState = {
  error?: 'VALIDATION_ERROR' | 'INVALID_CNE' | 'INVALID_SCOPE' | 'NOT_EDITABLE';
  fieldErrors?: RoleRequestFieldErrors;
};

export type ForgotPasswordActionState = {
  sent?: boolean;
  error?: 'VALIDATION_ERROR' | 'RATE_LIMITED';
};

/** /forgot-password (D3-M2-02): the same answer whether or not the email has an account. */
export async function forgotPasswordAction(
  _prev: ForgotPasswordActionState,
  formData: FormData,
): Promise<ForgotPasswordActionState> {
  const result = await requestReset(formData.get('email'), clientIp(await headers()));
  return result.ok ? { sent: true } : { error: result.error };
}

export type SetPasswordActionState = {
  error?: Extract<SetPasswordResult, { ok: false }>['error'];
};

const str = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

async function forgetDevLogin() {
  (await cookies()).delete(DEV_USER_COOKIE);
}

export async function signInAction(
  _prev: SignInActionState,
  formData: FormData,
): Promise<SignInActionState> {
  const parsed = SignInSchema.safeParse({
    email: str(formData.get('email')),
    password: str(formData.get('password')),
  });
  if (!parsed.success) return { error: 'INVALID_INPUT' };

  const result = await signInWithPassword(
    parsed.data.email,
    parsed.data.password,
    clientIp(await headers()),
  );
  if (!result.ok) return { error: result.error };

  await forgetDevLogin();
  if (result.secondFactor !== 'not-required') redirect('/sign-in/two-factor');
  redirect(result.status === 'PENDING' ? '/pending' : '/');
}

export async function signUpAction(
  _prev: SignUpActionState,
  formData: FormData,
): Promise<SignUpActionState> {
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'fr';
  const result = await signUpPendingUser(
    {
      name: str(formData.get('name')),
      email: str(formData.get('email')),
      password: str(formData.get('password')),
      passwordConfirm: str(formData.get('passwordConfirm')),
    },
    { ip: clientIp(await headers()), locale },
  );
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors };
  // No session yet: the address is confirmed first, then the person signs in (D3-M2-01).
  redirect('/sign-up/check-email');
}

/** /confirm-email: the button that uses the link (a mail scanner opening the page uses nothing). */
export async function confirmEmailAction(formData: FormData): Promise<void> {
  const ok = await confirmEmail(formData.get('token'));
  redirect(ok ? '/sign-in?email=confirmed' : '/confirm-email?invalid=1');
}

export type ResendState = { result?: 'SENT' | 'RATE_LIMITED' | 'ALREADY' };

export async function resendConfirmationAction(): Promise<ResendState> {
  const user = await requireUser({ allowPending: true });
  return { result: await resendConfirmation(user.id) };
}

export async function submitRoleRequestAction(
  _prev: RoleRequestActionState,
  formData: FormData,
): Promise<RoleRequestActionState> {
  // Only a PENDING account asks for a role; approved accounts go home.
  const user = await requireUser({ allowPending: true });
  if (user.status !== 'PENDING') return { error: 'NOT_EDITABLE' };
  // A role is asked for only from a confirmed address (D3-M2-01).
  if (!(await isEmailConfirmed(user.id))) return { error: 'NOT_EDITABLE' };

  const result = await submitUserRoleRequest(user.id, {
    role: formData.get('role'),
    scopeType: formData.get('scopeType'),
    scopeId: formData.get('scopeId') || null,
    idType: formData.get('idType'),
    idNumber: formData.get('idNumber'),
  });
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors };
  redirect('/pending');
}

export async function setPasswordAction(
  _prev: SetPasswordActionState,
  formData: FormData,
): Promise<SetPasswordActionState> {
  const result = await setPassword({
    token: formData.get('token'),
    password: formData.get('password'),
    passwordConfirm: formData.get('passwordConfirm'),
  });
  if (!result.ok) return { error: result.error };
  // Every session of the account was closed; this browser signs in fresh with the new password.
  (await cookies()).delete(DEV_USER_COOKIE);
  redirect('/sign-in?password=set');
}

/** The review queue's form. The outcome comes back in the URL as a code (no personal data). */
export async function decideAccountAction(formData: FormData): Promise<void> {
  const decision = str(formData.get('decision'));
  let code: 'OK' | DecisionError = 'VALIDATION_ERROR';
  if (decision === 'APPROVE' || decision === 'REJECT' || decision === 'MORE_INFO') {
    const result = await decideAccount({
      assignmentId: str(formData.get('assignmentId')),
      decision,
      note: str(formData.get('note')).trim() || undefined,
      identityChecked: formData.get('identityChecked') === 'on',
    });
    code = result.ok ? 'OK' : result.error;
  }
  revalidatePath('/admin/accounts');
  redirect(`/admin/accounts?result=${code}`);
}

export async function signOutAction(): Promise<void> {
  const user = await getCurrentUser();
  await endCurrentSession(user?.id ?? null);
  await forgetDevLogin();
  redirect('/sign-in');
}
