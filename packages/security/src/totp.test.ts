import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import {
  base32Decode,
  base32Encode,
  decryptSecret,
  encryptSecret,
  hashRecoveryCode,
  hotp,
  newRecoveryCodes,
  newTotpSecret,
  otpauthUri,
  totp,
  verifyTotp,
} from './totp';

// RFC 6238 appendix B, SHA-1, secret "12345678901234567890" (last 6 of the 8-digit values).
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));
const VECTORS: [number, string][] = [
  [59, '287082'],
  [1111111109, '081804'],
  [1111111111, '050471'],
  [1234567890, '005924'],
  [2000000000, '279037'],
];

describe('TOTP (D2-M1-01)', () => {
  it('MFA-01 matches the RFC 6238 test vectors', () => {
    for (const [t, code] of VECTORS) expect(totp(RFC_SECRET, t * 1000)).toBe(code);
    // RFC 4226 appendix D, counter 0 and 9.
    const key = Buffer.from('12345678901234567890');
    expect(hotp(key, 0)).toBe('755224');
    expect(hotp(key, 9)).toBe('520489');
  });

  it('MFA-02 base32 round-trips, and a new secret is 160 bits', () => {
    for (let i = 0; i < 20; i++) {
      const b = randomBytes(i);
      expect(base32Decode(base32Encode(b)).equals(b)).toBe(true);
    }
    expect(base32Decode(newTotpSecret())).toHaveLength(20);
    expect(() => base32Decode('NOT*BASE32')).toThrow();
  });

  it('MFA-03 accepts ±1 step, refuses older steps and anything reused', () => {
    const s = newTotpSecret();
    const now = 1_800_000_000_000;
    const step = Math.floor(now / 30_000);
    expect(verifyTotp(s, totp(s, now), now, null)).toBe(step);
    expect(verifyTotp(s, totp(s, now - 30_000), now, null)).toBe(step - 1);
    expect(verifyTotp(s, totp(s, now + 30_000), now, null)).toBe(step + 1);
    expect(verifyTotp(s, totp(s, now - 60_000), now, null)).toBeNull();
    // Replay: the same code after it was used, and any earlier step.
    expect(verifyTotp(s, totp(s, now), now, step)).toBeNull();
    expect(verifyTotp(s, totp(s, now - 30_000), now, step - 1)).toBeNull();
    expect(verifyTotp(s, 'abcdef', now, null)).toBeNull();
    expect(verifyTotp(s, '12345', now, null)).toBeNull();
  });

  it('MFA-04 encrypts secrets with AES-GCM: random IV, tamper-evident, key-bound', () => {
    const key = randomBytes(32).toString('base64');
    const secret = newTotpSecret();
    const a = encryptSecret(secret, key);
    expect(a).not.toContain(secret);
    expect(encryptSecret(secret, key)).not.toBe(a);
    expect(decryptSecret(a, key)).toBe(secret);
    const parts = a.split('.');
    const flipped = [...parts.slice(0, 3), Buffer.from('x' + parts[3]).toString('base64url')].join(
      '.',
    );
    expect(() => decryptSecret(flipped, key)).toThrow();
    expect(() => decryptSecret(a, randomBytes(32).toString('base64'))).toThrow();
    expect(() => encryptSecret(secret, randomBytes(16).toString('base64'))).toThrow();
  });

  it('MFA-05 recovery codes are unique, and their hash ignores case and dashes', () => {
    const codes = newRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    expect(codes[0]).toMatch(/^[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}$/);
    expect(hashRecoveryCode(codes[0]!.toLowerCase().replace(/-/g, ' '))).toBe(
      hashRecoveryCode(codes[0]!),
    );
  });

  it('MFA-06 builds the otpauth URI the authenticator apps read', () => {
    expect(otpauthUri('TimeLAB', 'a@b.c', 'ABC')).toBe(
      'otpauth://totp/TimeLAB%3Aa%40b.c?secret=ABC&issuer=TimeLAB&algorithm=SHA1&digits=6&period=30',
    );
  });
});
