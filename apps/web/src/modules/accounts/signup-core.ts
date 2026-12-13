// Sign-up (D1-M2-02, S-01). Pure. Owner: M2.
import { SignUpInput, type AuditFn } from '@timelab/contracts';
import type { PasswordProblem } from '@timelab/security';
import { SIGNUP_LIMIT } from './policy';

export type SignUpField = 'name' | 'email' | 'password' | 'passwordConfirm';
export type SignUpFieldErrors = Partial<Record<SignUpField, string>>;

// A new account and a taken email get the same answer ("check your email"): only the owner of
// the address learns which it was, from the email itself (D3-M2-01).
export type SignUpResult =
  | { ok: true }
  | {
      ok: false;
      error: 'VALIDATION_ERROR' | 'RATE_LIMITED';
      fieldErrors?: SignUpFieldErrors;
    };

export type SignUpDeps = {
  /** Counts one attempt and returns the count in the window (per IP and per email). */
  hitIp: () => Promise<number>;
  hitEmail: (email: string) => Promise<number>;
  checkPolicy: (
    password: string,
    person: { email: string; name: string },
  ) => PasswordProblem | null;
  hashPassword: (password: string) => Promise<string>;
  /** Creates the PENDING user; null when the email is already taken (even by a parallel sign-up). */
  createPendingUser: (data: {
    name: string;
    email: string;
    passwordHash: string;
    locale: 'fr' | 'en';
  }) => Promise<{ id: string } | null>;
  audit: AuditFn;
  /** Emails the confirmation link to a new account (run after the answer, see `later`). */
  sendConfirmation: (userId: string) => Promise<void>;
  /** Runs work after the answer, so its time does not show (inline in tests). */
  later: (work: () => Promise<void>) => void;
};

const FIELDS: readonly SignUpField[] = ['name', 'email', 'password', 'passwordConfirm'];

export async function registerPendingUser(
  raw: Record<string, unknown>,
  locale: 'fr' | 'en',
  deps: SignUpDeps,
): Promise<SignUpResult> {
  const parsed = SignUpInput.safeParse({
    ...raw,
    email: typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : raw.email,
  });
  if (!parsed.success) {
    const fieldErrors: SignUpFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (FIELDS.includes(field as SignUpField)) {
        fieldErrors[field as SignUpField] ??=
          field === 'passwordConfirm'
            ? 'MISMATCH'
            : field === 'password'
              ? 'TOO_SHORT_OR_LONG'
              : 'INVALID';
      }
    }
    return { ok: false, error: 'VALIDATION_ERROR', fieldErrors };
  }
  const { name, email, password } = parsed.data;

  // Both limits count every attempt, valid or not.
  const [byIp, byEmail] = await Promise.all([deps.hitIp(), deps.hitEmail(email)]);
  if (byIp > SIGNUP_LIMIT || byEmail > SIGNUP_LIMIT) return { ok: false, error: 'RATE_LIMITED' };

  const problem = deps.checkPolicy(password, { email, name });
  if (problem) return { ok: false, error: 'VALIDATION_ERROR', fieldErrors: { password: problem } };

  // Hash before looking at the email, so a taken email costs the same time as a new one.
  const passwordHash = await deps.hashPassword(password);
  const created = await deps.createPendingUser({ name, email, passwordHash, locale });
  if (!created) {
    await deps.audit({
      actorId: null,
      action: 'account.sign_up_duplicate',
      entity: 'User',
      entityId: 'email-taken',
    });
    return { ok: true };
  }

  await deps.audit({
    actorId: created.id,
    action: 'account.sign_up',
    entity: 'User',
    entityId: created.id,
    after: { status: 'PENDING' },
  });
  deps.later(() => deps.sendConfirmation(created.id));
  return { ok: true };
}
