// Two-factor sign-in (TOTP) for privileged roles. Owner: M1 (D2-M1-01).
// Rules in core.ts; this file wires them to the database. Secrets are encrypted at rest with
// MFA_ENCRYPTION_KEY; recovery codes are stored as SHA-256 hashes. Every outcome is audited.
//
// Each accepted code is claimed with a conditional write (lastStep, or the recovery hash still
// in the list), so two parallel requests can never both use the same code.
import 'server-only';
import { renderSVG } from 'uqr';
import { prisma } from '@timelab/db';
import type { Role, SecondFactorStatusFn, VerifySecondFactorFn } from '@timelab/contracts';
import {
  decryptSecret,
  encryptSecret,
  hashRecoveryCode,
  newRecoveryCodes,
  newTotpSecret,
  otpauthUri,
  verifyTotp,
} from '@timelab/security';
import { audit } from '@/modules/audit';
import { dbRateLimit, rateKey } from '@/modules/accounts/rate-limit';
import { getSetting } from '@/modules/settings';
import {
  MFA_IP_FAILURE_LIMIT,
  MFA_IP_WINDOW_MS,
  MFA_LOCK_MS,
  MFA_MAX_FAILURES,
  RECOVERY_CODE_COUNT,
  codeKind,
  isLocked,
  secondFactorState,
} from './core';

export const ISSUER = 'TimeLAB';

function key(): string {
  const k = process.env.MFA_ENCRYPTION_KEY;
  if (!k) throw new Error('MFA_ENCRYPTION_KEY is not set (see .env.example)');
  return k;
}

async function grantedRoles(userId: string): Promise<{ role: Role }[]> {
  return prisma.roleAssignment.findMany({
    where: { userId, status: 'GRANTED' },
    select: { role: true },
  });
}

export const secondFactorStatus: SecondFactorStatusFn = async (userId) => {
  const [roles, twoFactor, extra] = await Promise.all([
    grantedRoles(userId),
    prisma.twoFactor.findUnique({ where: { userId }, select: { enabledAt: true } }),
    getSetting<string[]>('accounts.twoFactor.extraRoles'),
  ]);
  return secondFactorState(roles, twoFactor, Array.isArray(extra) ? extra : []);
};

export type CodeResult =
  | { ok: true; via: 'totp' | 'recovery' }
  | { ok: false; error: 'INVALID_CODE' | 'LOCKED' | 'TOO_MANY_ATTEMPTS' | 'NOT_ENROLLED' };

/**
 * Checks one code for the user. `enrolling`: the factor is not on yet and only a TOTP code from
 * the new secret counts. `ip`: counts failures per address (null for internal callers).
 */
export async function checkCode(
  userId: string,
  input: string,
  opts: { ip: string | null; enrolling?: boolean },
  now = new Date(),
): Promise<CodeResult> {
  const ipKey = opts.ip ? rateKey('mfa-fail:ip', opts.ip) : null;
  if (ipKey && (await dbRateLimit.peek(ipKey, now)) >= MFA_IP_FAILURE_LIMIT) {
    return { ok: false, error: 'TOO_MANY_ATTEMPTS' };
  }

  const tf = await prisma.twoFactor.findUnique({ where: { userId } });
  if (!tf || (opts.enrolling ? tf.enabledAt !== null : tf.enabledAt === null)) {
    return { ok: false, error: 'NOT_ENROLLED' };
  }
  if (isLocked(tf.lockedUntil, now)) {
    await audit({
      actorId: userId,
      action: 'mfa.refused_locked',
      entity: 'User',
      entityId: userId,
    });
    return { ok: false, error: 'LOCKED' };
  }
  const notLocked = { OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] };

  const kind = codeKind(input);
  if (kind === 'totp') {
    const step = verifyTotp(decryptSecret(tf.secret, key()), input, now.getTime(), tf.lastStep);
    if (step !== null) {
      const { count } = await prisma.twoFactor.updateMany({
        where: {
          userId,
          AND: [{ OR: [{ lastStep: null }, { lastStep: { lt: step } }] }, notLocked],
        },
        data: { lastStep: step, failures: 0, lockedUntil: null },
      });
      if (count === 1) return { ok: true, via: 'totp' };
    }
  } else if (kind === 'recovery' && !opts.enrolling) {
    const hash = hashRecoveryCode(input);
    const rows = await prisma.$queryRaw<{ left: number }[]>`
      UPDATE "TwoFactor" SET
        "recoveryCodes" = array_remove("recoveryCodes", ${hash}),
        "failures" = 0, "lockedUntil" = NULL
      WHERE "userId" = ${userId} AND ${hash} = ANY("recoveryCodes")
        AND ("lockedUntil" IS NULL OR "lockedUntil" <= ${now})
      RETURNING cardinality("recoveryCodes") AS "left"`;
    if (rows.length === 1) {
      await audit({
        actorId: userId,
        action: 'mfa.recovery_code_used',
        entity: 'User',
        entityId: userId,
        after: { left: Number(rows[0]!.left) },
      });
      return { ok: true, via: 'recovery' };
    }
  }

  // Wrong, reused or malformed code.
  if (ipKey) await dbRateLimit.hit(ipKey, MFA_IP_WINDOW_MS, now);
  const counted = await prisma.$queryRaw<{ failures: number }[]>`
    UPDATE "TwoFactor" SET "failures" = "failures" + 1 WHERE "userId" = ${userId}
    RETURNING "failures"`;
  const failures = Number(counted[0]?.failures ?? 0);
  if (failures >= MFA_MAX_FAILURES) {
    const until = new Date(now.getTime() + MFA_LOCK_MS);
    await prisma.twoFactor.update({
      where: { userId },
      data: { lockedUntil: until, failures: 0 },
    });
    await audit({
      actorId: userId,
      action: 'mfa.locked',
      entity: 'User',
      entityId: userId,
      after: { lockedUntil: until.toISOString() },
    });
    return { ok: false, error: 'LOCKED' };
  }
  await audit({
    actorId: userId,
    action: 'mfa.code_refused',
    entity: 'User',
    entityId: userId,
    after: { failures, enrolling: !!opts.enrolling },
  });
  return { ok: false, error: 'INVALID_CODE' };
}

/** The contract's entry point (sign-in uses checkCode, which also limits per IP). */
export const verifySecondFactor: VerifySecondFactorFn = async (userId, code) =>
  (await checkCode(userId, code, { ip: null })).ok;

export type Enrolment = { secret: string; uri: string; qrSvg: string };

/**
 * The secret to scan, made once and kept until the first code confirms it (so reloading the
 * page does not invalidate an app that already scanned it). Null if the factor is already on.
 */
export async function enrolmentSecret(userId: string): Promise<Enrolment | null> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true, twoFactor: { select: { secret: true, enabledAt: true } } },
  });
  if (user.twoFactor?.enabledAt) return null;
  let secret: string;
  if (user.twoFactor) {
    secret = decryptSecret(user.twoFactor.secret, key());
  } else {
    secret = newTotpSecret();
    await prisma.twoFactor.upsert({
      where: { userId },
      create: { userId, secret: encryptSecret(secret, key()) },
      update: {},
    });
    // A parallel request may have written first: use whatever is stored.
    const stored = await prisma.twoFactor.findUniqueOrThrow({ where: { userId } });
    secret = decryptSecret(stored.secret, key());
  }
  const uri = otpauthUri(ISSUER, user.email, secret);
  return { secret, uri, qrSvg: renderSVG(uri, { border: 2 }) };
}

/** Confirms the new secret with one code, turns the factor on and returns the recovery codes. */
export async function confirmEnrolment(
  userId: string,
  code: string,
  ip: string | null,
): Promise<{ ok: true; recoveryCodes: string[] } | Extract<CodeResult, { ok: false }>> {
  const result = await checkCode(userId, code, { ip, enrolling: true });
  if (!result.ok) return result;
  const recoveryCodes = newRecoveryCodes(RECOVERY_CODE_COUNT);
  const { count } = await prisma.twoFactor.updateMany({
    where: { userId, enabledAt: null },
    data: { enabledAt: new Date(), recoveryCodes: recoveryCodes.map(hashRecoveryCode) },
  });
  if (count !== 1) return { ok: false, error: 'NOT_ENROLLED' };
  await audit({ actorId: userId, action: 'mfa.enrolled', entity: 'User', entityId: userId });
  return { ok: true, recoveryCodes };
}

/** New recovery codes (the old ones stop working); needs a current code from the app. */
export async function regenerateRecoveryCodes(
  userId: string,
  code: string,
  ip: string | null,
): Promise<{ ok: true; recoveryCodes: string[] } | Extract<CodeResult, { ok: false }>> {
  if (codeKind(code) !== 'totp') return { ok: false, error: 'INVALID_CODE' };
  const result = await checkCode(userId, code, { ip });
  if (!result.ok) return result;
  const recoveryCodes = newRecoveryCodes(RECOVERY_CODE_COUNT);
  await prisma.twoFactor.update({
    where: { userId },
    data: { recoveryCodes: recoveryCodes.map(hashRecoveryCode) },
  });
  await audit({
    actorId: userId,
    action: 'mfa.recovery_codes_renewed',
    entity: 'User',
    entityId: userId,
  });
  return { ok: true, recoveryCodes };
}

export async function twoFactorSummary(userId: string) {
  const [tf, state] = await Promise.all([
    prisma.twoFactor.findUnique({
      where: { userId },
      select: { enabledAt: true, recoveryCodes: true },
    }),
    secondFactorStatus(userId),
  ]);
  return {
    enabledAt: tf?.enabledAt ?? null,
    recoveryLeft: tf?.enabledAt ? tf.recoveryCodes.length : 0,
    required: state !== 'not-required',
  };
}
