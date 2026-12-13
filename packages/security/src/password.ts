// Password hashing: Argon2id with the OWASP-recommended parameters (19 MiB, 2 passes, 1 lane).
// The ONLY place passwords are hashed or verified (seed, sign-in, reset, invite). Owner: M1.
// Parameters live in the hash string, so raising them later only affects new hashes;
// needsRehash() tells sign-in when to upgrade a stored hash.
import { hash, verify } from '@node-rs/argon2';

export const ARGON2_PARAMS = {
  algorithm: 2, // Algorithm.Argon2id (a const enum, not importable with isolatedModules)
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export async function hashPassword(plain: string): Promise<string> {
  const length = [...plain].length; // code points, as in checkPasswordPolicy
  if (length < PASSWORD_MIN_LENGTH || length > PASSWORD_MAX_LENGTH) {
    throw new Error('Password length out of policy');
  }
  return hash(plain, ARGON2_PARAMS);
}

// Verified against when there is no usable hash (unknown email, account without a password),
// so a sign-in takes the same time whether or not the account exists.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hash('timelab-no-such-account', ARGON2_PARAMS));

/**
 * Checks a password. Returns false (never throws) for missing or malformed hashes, after
 * spending the same time as a real check, so callers can pass `user?.passwordHash` directly.
 */
export async function verifyPassword(
  storedHash: string | null | undefined,
  plain: string,
): Promise<boolean> {
  const usable = !!storedHash && storedHash.startsWith('$argon2id$');
  try {
    const ok = await verify(usable ? storedHash : await getDummyHash(), plain);
    return usable && ok;
  } catch {
    return false;
  }
}

export function needsRehash(storedHash: string): boolean {
  const m = /^\$argon2id\$v=\d+\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(storedHash);
  if (!m) return true;
  return (
    Number(m[1]) < ARGON2_PARAMS.memoryCost ||
    Number(m[2]) < ARGON2_PARAMS.timeCost ||
    Number(m[3]) < ARGON2_PARAMS.parallelism
  );
}
