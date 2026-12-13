// Password reset request (D3-M2-02, S-04, FR-09). Pure. Owner: M2.
// The answer is the same whether or not the email has an account, and it comes back before any
// lookup is made (the work runs after the answer), so neither the text nor the time tells.
import { z } from 'zod';
import type { AuditFn } from '@timelab/contracts';

export const RESET_LIMIT = 5; // per IP and per email, per hour
export const RESET_WINDOW_MS = 60 * 60_000;

const ResetEmail = z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254));

export type ResetRequestResult =
  { ok: true } | { ok: false; error: 'VALIDATION_ERROR' | 'RATE_LIMITED' };

export type ResetAccount = { id: string; email: string; name: string; locale: string };

export type ResetDeps = {
  hitIp: () => Promise<number>;
  hitEmail: (email: string) => Promise<number>;
  /** Only accounts that may sign in: ACTIVE or PENDING with a password. */
  findAccount: (email: string) => Promise<ResetAccount | null>;
  /** Ends earlier unused reset links of the account and stores the new one (hashed). */
  issueToken: (userId: string, now: Date) => Promise<string>;
  send: (account: ResetAccount, token: string) => Promise<boolean>;
  audit: AuditFn;
  /** Runs the work after the answer (inline in tests). */
  later: (work: () => Promise<void>) => void;
  now: () => Date;
};

export async function requestPasswordReset(
  rawEmail: unknown,
  deps: ResetDeps,
): Promise<ResetRequestResult> {
  const parsed = ResetEmail.safeParse(rawEmail);
  if (!parsed.success) return { ok: false, error: 'VALIDATION_ERROR' };
  const email = parsed.data;

  const [byIp, byEmail] = await Promise.all([deps.hitIp(), deps.hitEmail(email)]);
  if (byIp > RESET_LIMIT || byEmail > RESET_LIMIT) return { ok: false, error: 'RATE_LIMITED' };

  deps.later(async () => {
    const account = await deps.findAccount(email);
    if (!account) {
      await deps.audit({
        actorId: null,
        action: 'account.reset_unknown',
        entity: 'User',
        entityId: 'unknown',
      });
      return;
    }
    const token = await deps.issueToken(account.id, deps.now());
    const delivered = await deps.send(account, token);
    await deps.audit({
      actorId: account.id,
      action: 'account.reset_requested',
      entity: 'User',
      entityId: account.id,
      after: { delivered },
    });
  });
  return { ok: true };
}
