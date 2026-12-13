// /set-password?token=… (D1-M2-01): the first password of an invited account (the Direction
// invitation, D0-M1-09) and, from D3-M2-02, a password reset. Pure. Owner: M2.
import { z } from 'zod';
import type { AuditFn } from '@timelab/contracts';
import type { PasswordProblem } from '@timelab/security';

export const SET_PASSWORD_PURPOSES = ['INVITE', 'RESET'] as const;
type Purpose = (typeof SET_PASSWORD_PURPOSES)[number];

// generateToken() gives 43 base64url characters; anything else is not one of ours.
export const TokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export type TokenRecord = {
  id: string;
  purpose: Purpose;
  user: { id: string; email: string; name: string };
};

export type SetPasswordResult =
  | { ok: true; userId: string }
  | { ok: false; error: 'INVALID_TOKEN' | 'MISMATCH' | PasswordProblem };

export type SetPasswordDeps = {
  /** An unused, unexpired token of an allowed purpose, by its hash. */
  findUsableToken: (tokenHash: string, now: Date) => Promise<TokenRecord | null>;
  checkPolicy: (
    password: string,
    person: { email: string; name: string },
  ) => PasswordProblem | null;
  hashToken: (token: string) => string;
  hashPassword: (password: string) => Promise<string>;
  /**
   * In one transaction: marks the token used only if it is still unused (false otherwise, so
   * two parallel submits cannot both succeed), sets the password, clears any lockout and
   * closes every session of the user.
   */
  consume: (tokenId: string, userId: string, passwordHash: string, now: Date) => Promise<boolean>;
  audit: AuditFn;
  now?: () => Date;
};

export async function setPasswordWithToken(
  input: { token: unknown; password: unknown; passwordConfirm: unknown },
  deps: SetPasswordDeps,
): Promise<SetPasswordResult> {
  const now = deps.now?.() ?? new Date();
  const token = TokenSchema.safeParse(input.token);
  if (!token.success) return { ok: false, error: 'INVALID_TOKEN' };
  const record = await deps.findUsableToken(deps.hashToken(token.data), now);
  if (!record) return { ok: false, error: 'INVALID_TOKEN' };

  const password = typeof input.password === 'string' ? input.password : '';
  const problem = deps.checkPolicy(password, record.user);
  if (problem) return { ok: false, error: problem };
  if (password !== input.passwordConfirm) return { ok: false, error: 'MISMATCH' };

  const passwordHash = await deps.hashPassword(password);
  if (!(await deps.consume(record.id, record.user.id, passwordHash, now))) {
    return { ok: false, error: 'INVALID_TOKEN' };
  }
  await deps.audit({
    actorId: record.user.id,
    action: record.purpose === 'INVITE' ? 'account.password_set' : 'account.password_reset',
    entity: 'User',
    entityId: record.user.id,
  });
  return { ok: true, userId: record.user.id };
}
